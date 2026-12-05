/**
 * 論文レポート 変更用 Cloudflare Worker
 *
 * Web アプリから「名前＋パスワード」を受け取り、許可された人だけが
 *   - キーワード等の設定（paper-report/config.json）の変更
 *   - レポートの手動作成（GitHub Actions の実行）
 * をできるようにします。また、アプリがレポートと設定を読むための GET /read も提供します
 * （ブラウザから GitHub API を直接読むと、1時間60回の上限にすぐ当たるため）。GitHub のトークンはこの Worker の Secret にだけ置き、利用者には渡しません。
 *
 * 必要な設定（Cloudflare ダッシュボード → Worker → Settings）
 *   Secrets
 *     GITHUB_TOKEN   : TIL だけに Contents / Actions の Read and write を付けた Fine-grained token
 *     USERS          : {"名前": "pbkdf2$100000$<salt>$<hash>", ...}  （hash.html で作成）
 *   Variables
 *     ALLOWED_ORIGIN : https://sys-tile.github.io
 *     REPO           : Sys-Tile/TIL
 *     BRANCH         : （任意）空なら既定ブランチ
 *   KV namespace binding
 *     ATTEMPTS       : 試行回数の記録用
 */

const MAX_FAILURES = 5;          // この回数失敗したら
const LOCK_SECONDS = 15 * 60;    // この時間ロック
const CONFIG_PATH = "paper-report/config.json";
const WORKFLOW = "paper-report.yml";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "null",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    };
    const json = (status, body) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (!allowed.includes(origin)) return json(403, { error: "許可されていない呼び出し元です" });

    // ---- 読み取り（認証不要。公開リポジトリの中の決まったファイルだけ）
    if (request.method === "GET") {
      const url = new URL(request.url);
      if (url.pathname.replace(/^\/+/, "") !== "read") return json(404, { error: "不明な操作です" });
      const file = url.searchParams.get("file") || "";
      if (!/^(config\.json|reports\/index\.json|reports\/[A-Za-z0-9_-]{1,64}\.json)$/.test(file)) {
        return json(400, { error: "読めないファイルです" });
      }
      try {
        const text = await github(env).readRaw(`paper-report/${file}`);
        return new Response(text, {
          status: 200,
          headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
        });
      } catch (e) {
        const notFound = String(e.message).includes("GitHub 404");
        return json(notFound ? 404 : 502, { error: `読み込みに失敗しました: ${String(e.message).slice(0, 150)}` });
      }
    }
    if (request.method !== "POST") return json(405, { error: "GET か POST のみ受け付けます" });

    let body;
    try { body = await request.json(); } catch { return json(400, { error: "リクエストの形式が正しくありません" }); }

    const action = new URL(request.url).pathname.replace(/^\/+/, "");
    if (!["login", "config", "run"].includes(action)) return json(404, { error: "不明な操作です" });

    // ---- 認証（試行回数制限つき）
    const name = String(body.name || "").trim().slice(0, 64);
    const password = String(body.password || "");
    if (!name || !password) return json(400, { error: "名前とパスワードを入力してください" });

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const lockKeys = [`fail:user:${name.toLowerCase()}`, `fail:ip:${ip}`];
    for (const key of lockKeys) {
      const n = Number((await env.ATTEMPTS.get(key)) || 0);
      if (n >= MAX_FAILURES) {
        return json(429, { error: "失敗が続いたため、しばらくロックしています。15分ほど待ってからやり直してください" });
      }
    }

    const user = await verifyUser(env, name, password);
    if (!user) {
      for (const key of lockKeys) {
        const n = Number((await env.ATTEMPTS.get(key)) || 0) + 1;
        await env.ATTEMPTS.put(key, String(n), { expirationTtl: LOCK_SECONDS });
      }
      return json(401, { error: "名前またはパスワードが違います" });
    }
    await Promise.all(lockKeys.map((k) => env.ATTEMPTS.delete(k)));

    // ---- 操作
    try {
      if (action === "login") return json(200, { ok: true, name: user });
      const gh = github(env);
      if (action === "run") {
        await gh.dispatch();
        return json(200, { ok: true });
      }
      // action === "config"
      const update = validateConfig(body.config);
      if (typeof update === "string") return json(400, { error: update });
      const { config, sha } = await gh.getConfig();
      const next = { ...config, ...update };
      if (!(next.keywords || []).length && !(next.required_keywords || []).length) {
        return json(400, { error: "キーワードを1つ以上設定してください" });
      }
      await gh.putConfig(next, sha, `Update paper report keywords (by ${user})`);
      return json(200, { ok: true, config: next });
    } catch (e) {
      return json(502, { error: `GitHub への反映に失敗しました: ${String(e.message || e).slice(0, 200)}` });
    }
  },
};

// ---------------------------------------------------------------- パスワード照合

async function verifyUser(env, name, password) {
  let users;
  try { users = JSON.parse(env.USERS || "{}"); } catch { return false; }
  // 名前の大文字小文字は区別しない
  const entry = Object.entries(users).find(([k]) => k.toLowerCase() === name.toLowerCase());
  // 存在しない名前でも同じだけ計算して、名前の有無を時間差で推測されないようにする
  const stored = entry ? entry[1] : "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
  const result = await checkPassword(password, stored);
  return entry && result ? entry[0] : null;
}

export async function checkPassword(password, stored) {
  const [scheme, iterStr, saltB64, hashB64] = String(stored).split("$");
  const iterations = Number(iterStr);
  if (scheme !== "pbkdf2" || !iterations || !saltB64 || !hashB64) return false;
  const salt = b64ToBytes(saltB64);
  const expected = b64ToBytes(hashB64);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: Math.min(iterations, 100000) }, key, expected.length * 8));
  // 定数時間で比較
  let diff = bits.length ^ expected.length;
  for (let i = 0; i < Math.min(bits.length, expected.length); i++) diff |= bits[i] ^ expected[i];
  return diff === 0;
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// ---------------------------------------------------------------- 入力チェック

export function validateConfig(c) {
  if (!c || typeof c !== "object") return "設定の形式が正しくありません";
  const out = {};
  if (c.theme !== undefined) {
    if (typeof c.theme !== "string" || !c.theme.trim() || c.theme.length > 50) return "テーマは1〜50文字で入力してください";
    out.theme = c.theme.trim();
  }
  const kwList = (list, label, min) => {
    if (!Array.isArray(list) || list.length < min || list.length > 20) return `${label}は${min}〜20個にしてください`;
    const kws = [];
    for (const k of list) {
      // 検索式を壊す記号（引用符・括弧）は使えません
      if (typeof k !== "string" || !k.trim() || k.length > 80 || /["()\[\]]/.test(k)) return `使えないキーワードがあります: ${String(k).slice(0, 30)}`;
      if (!kws.includes(k.trim())) kws.push(k.trim());
    }
    return kws;
  };
  if (c.keywords !== undefined) {
    const r = kwList(c.keywords, "「いずれかを含む」キーワード", 0);
    if (typeof r === "string") return r;
    out.keywords = r;
  }
  if (c.required_keywords !== undefined) {
    const r = kwList(c.required_keywords, "「必ず含む」キーワード", 0);
    if (typeof r === "string") return r;
    out.required_keywords = r;
  }
  if (out.keywords && out.required_keywords && !out.keywords.length && !out.required_keywords.length) {
    return "キーワードを1つ以上設定してください";
  }
  if (c.study_type !== undefined) {
    const st = c.study_type;
    if (st === null || st.type === null || st.type === "" || st.type === "any") {
      out.study_type = null;
    } else if (["animal", "human", "in_vitro"].includes(st.type) && ["only", "prefer", "exclude"].includes(st.mode)) {
      out.study_type = { type: st.type, mode: st.mode };
    } else {
      return "研究の種類の指定が正しくありません";
    }
  }
  if (c.lookback_days !== undefined) {
    const d = Number(c.lookback_days);
    if (!Number.isInteger(d) || d < 7 || d > 1825) return "直近の日数は7〜1825日にしてください";
    out.lookback_days = d;
  }
  if (c.date_from !== undefined || c.date_to !== undefined) {
    const f = c.date_from || null;
    const t = c.date_to || null;
    const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
    if ((f === null) !== (t === null)) return "開始日と終了日は両方入力してください";
    if (f !== null) {
      if (!isDate(f) || !isDate(t)) return "日付の形式が正しくありません";
      if (f > t) return "開始日が終了日より後になっています";
      if (f < "1950-01-01") return "開始日は1950年以降にしてください";
    }
    out.date_from = f;
    out.date_to = t;
  }
  if (c.top_n !== undefined) {
    const n = Number(c.top_n);
    if (!Number.isInteger(n) || n < 1 || n > 20) return "要約する本数は1〜20にしてください";
    out.top_n = n;
  }
  if (!Object.keys(out).length) return "変更する項目がありません";
  return out;
}

// ---------------------------------------------------------------- GitHub

function github(env) {
  const repo = env.REPO || "Sys-Tile/TIL";
  const headers = {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "paper-report-worker",
  };
  async function call(path, init = {}) {
    const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      ...init,
      headers: { ...headers, ...(init.body ? { "Content-Type": "application/json" } : {}) },
    });
    if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 150)}`);
    return res.status === 204 ? null : res.json();
  }
  async function branch() {
    return env.BRANCH || (await call("")).default_branch;
  }
  const enc = (s) => {
    let bin = "";
    for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
    return btoa(bin);
  };
  const dec = (b64) => new TextDecoder().decode(b64ToBytes(b64.replace(/\n/g, "")));
  return {
    async readRaw(path) {
      const ref = await branch();
      const res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`, {
        headers: { ...headers, Accept: "application/vnd.github.raw+json" },
      });
      if (!res.ok) throw new Error(`GitHub ${res.status}`);
      return res.text();
    },
    async getConfig() {
      const ref = await branch();
      const meta = await call(`/contents/${CONFIG_PATH}?ref=${encodeURIComponent(ref)}`);
      return { config: JSON.parse(dec(meta.content)), sha: meta.sha };
    },
    async putConfig(config, sha, message) {
      await call(`/contents/${CONFIG_PATH}`, {
        method: "PUT",
        body: JSON.stringify({ message, content: enc(JSON.stringify(config, null, 2) + "\n"), sha, branch: await branch() }),
      });
    },
    async dispatch() {
      await call(`/actions/workflows/${WORKFLOW}/dispatches`, { method: "POST", body: JSON.stringify({ ref: await branch() }) });
    },
  };
}
