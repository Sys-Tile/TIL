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

// 試行回数の上限。成功・失敗を問わず、15分の枠ごとに数えます
const WINDOW_SECONDS = 15 * 60;
const MAX_PER_USER_IP = 20;      // 同じ人・同じ回線から
const MAX_PER_IP = 40;           // 同じ回線から（名前を変えながら試すのを防ぐ）
const MAX_PER_USER = 60;         // 同じ人あて（回線を変えながら試すのを防ぐ）
const RUN_COOLDOWN_SECONDS = 120; // レポート作成の連続実行を防ぐ間隔（API の費用がかかるため）
const MAX_BODY_BYTES = 16 * 1024;
const MAX_PASSWORD_LENGTH = 256;
const CONFIG_PATH = "paper-report/config.json";
const WORKFLOW = "paper-report.yml";

// アプリが読む必要のあるファイルだけ（レポートの ID は YYYY-MM か range_開始_終了 の2種類）
const READABLE = /^(config\.json|reports\/index\.json|reports\/(\d{4}-\d{2}|range_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2})\.json)$/;

/** 利用者にそのまま見せてよいエラー */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** GitHub からのエラー。詳細はログにだけ残し、利用者には状態コードだけ見せます */
class GitHubError extends Error {
  constructor(status) {
    super(`GitHub ${status}`);
    this.status = status;
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
    const headers = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "null",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    };
    const respond = (status, text) =>
      new Response(text, { status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      // Origin はブラウザ以外なら偽装できるので、これは認証ではなく、ほかのサイトからの利用を断るためのものです
      if (!allowed.includes(origin)) throw new HttpError(403, "許可されていない呼び出し元です");
      if (request.method === "GET") return respond(200, await handleRead(request, env));
      if (request.method === "POST") return respond(200, JSON.stringify(await handleAction(request, env)));
      throw new HttpError(405, "GET か POST のみ受け付けます");
    } catch (e) {
      const [status, error] = publicError(e);
      return respond(status, JSON.stringify({ error }));
    }
  },
};

function publicError(e) {
  if (e instanceof HttpError) return [e.status, e.message];
  console.error(e);
  if (e instanceof GitHubError) {
    if (e.status === 404) return [404, "GitHub にファイルが見つかりません"];
    if (e.status === 409) return [409, "ほかの変更と重なりました。開き直してからもう一度お試しください"];
    return [502, `GitHub との通信に失敗しました (${e.status})`];
  }
  return [500, "サーバーでエラーが発生しました"];
}

const actionName = (request) => new URL(request.url).pathname.replace(/^\/+/, "");

// ---------------------------------------------------------------- 読み取り（認証不要）

/** 公開リポジトリの中の決まったファイルだけを返します */
async function handleRead(request, env) {
  if (actionName(request) !== "read") throw new HttpError(404, "不明な操作です");
  const file = new URL(request.url).searchParams.get("file") || "";
  if (!READABLE.test(file)) throw new HttpError(400, "読めないファイルです");
  return github(env).readRaw(`paper-report/${file}`);
}

// ---------------------------------------------------------------- 変更（要認証）

async function handleAction(request, env) {
  const action = actionName(request);
  if (!["login", "config", "run"].includes(action)) throw new HttpError(404, "不明な操作です");
  const body = await readBody(request);
  const user = await authenticate(request, env, body);
  if (action === "login") return { ok: true, name: user };
  if (action === "run") return runReport(env);
  return updateConfig(env, body.config, user);
}

async function readBody(request) {
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY_BYTES) throw new HttpError(413, "リクエストが大きすぎます");
  // Content-Length のないリクエストもあるので、読みながら上限を確かめます
  const chunks = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) throw new HttpError(413, "リクエストが大きすぎます");
      chunks.push(chunk);
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let body;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* 下でまとめて断ります */ }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "リクエストの形式が正しくありません");
  return body;
}

async function authenticate(request, env, body) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!name || !password) throw new HttpError(400, "名前とパスワードを入力してください");
  if (name.length > 64 || password.length > MAX_PASSWORD_LENGTH) throw new HttpError(400, "名前かパスワードが長すぎます");

  await countAttempt(env, name.toLowerCase(), clientNetwork(request.headers.get("CF-Connecting-IP") || "unknown"));
  const user = await verifyUser(env, name, password);
  if (!user) throw new HttpError(401, "名前またはパスワードが違います");
  return user;
}

/** IPv6 は1回線に /64 がまるごと割り当てられるため、上位64ビットでまとめて数えます */
export function clientNetwork(ip) {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

// KV は反映が遅れることがあるので、同じ実行環境に来た分はメモリでも数えて、同時に大量に試されるのを抑えます
const recent = new Map();

/**
 * パスワードを照合する前に、試行を1回分として記録します。
 * 照合の後に記録すると、同時に送られたリクエストが上限をすり抜けるためです。
 * 記録できないとき（KV の不調・上限）は、照合せずに断ります。
 */
async function countAttempt(env, name, network) {
  const slot = Math.floor(Date.now() / 1000 / WINDOW_SECONDS);
  for (const key of recent.keys()) if (!key.startsWith(`try:${slot}:`)) recent.delete(key);
  // 回線ごとの上限を最初に見て、上限を超えた相手には KV への書き込みを増やさせません
  const limits = [
    [`try:${slot}:ip:${network}`, MAX_PER_IP],
    [`try:${slot}:user-ip:${name}|${network}`, MAX_PER_USER_IP],
    [`try:${slot}:user:${name}`, MAX_PER_USER],
  ];
  for (const [key, max] of limits) {
    const inMemory = (recent.get(key) || 0) + 1;
    recent.set(key, inMemory);
    if (inMemory > max) throw tooMany();
    let count;
    try {
      count = Math.max(inMemory, Number(await env.ATTEMPTS.get(key) || 0) + 1);
      if (count <= max) await env.ATTEMPTS.put(key, String(count), { expirationTtl: WINDOW_SECONDS + 60 });
    } catch (e) {
      console.error(e);
      throw new HttpError(503, "いまは確認できません。少し待ってからやり直してください");
    }
    recent.set(key, Math.max(count, recent.get(key) || 0));
    if (count > max) throw tooMany();
  }
}

const tooMany = () => new HttpError(429, "操作が続いたため、しばらく受け付けを止めています。15分ほど待ってからやり直してください");

async function runReport(env) {
  const key = "run:last";
  if (await env.ATTEMPTS.get(key)) {
    throw new HttpError(429, "少し前にレポートの作成を始めたところです。2〜3分待ってからやり直してください");
  }
  await github(env).dispatch();
  // 記録に失敗しても、作成はもう始まっているので成功として返します
  try { await env.ATTEMPTS.put(key, "1", { expirationTtl: RUN_COOLDOWN_SECONDS }); } catch (e) { console.error(e); }
  return { ok: true };
}

async function updateConfig(env, input, user) {
  const update = validateConfig(input);
  if (typeof update === "string") throw new HttpError(400, update);
  const gh = github(env);
  const { config, sha } = await gh.getConfig();
  const next = { ...config, ...update };
  if (!(next.keywords || []).length && !(next.required_keywords || []).length) {
    throw new HttpError(400, "キーワードを1つ以上設定してください");
  }
  await gh.putConfig(next, sha, `Update paper report keywords (by ${user})`);
  return { ok: true, config: next };
}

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

// 改行などの制御文字。レポートの見出しや Actions のログに別の行を紛れ込ませられるため断ります
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

export function validateConfig(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return "設定の形式が正しくありません";
  const out = {};
  if (c.theme !== undefined) {
    if (typeof c.theme !== "string" || !c.theme.trim() || c.theme.length > 50) return "テーマは1〜50文字で入力してください";
    if (CONTROL_CHARS.test(c.theme)) return "テーマに改行などの文字は使えません";
    out.theme = c.theme.trim();
  }
  const kwList = (list, label, min) => {
    if (!Array.isArray(list) || list.length < min || list.length > 20) return `${label}は${min}〜20個にしてください`;
    const kws = [];
    for (const k of list) {
      // 検索式を壊す記号（引用符・括弧・バックスラッシュ）は使えません
      if (typeof k !== "string" || !k.trim() || k.length > 80 || /["()\[\]\\]/.test(k) || CONTROL_CHARS.test(k)) return `使えないキーワードがあります: ${String(k).slice(0, 30)}`;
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
    // Date は 2024-02-31 を3月2日と読み替えるので、元の文字列に戻るかどうかで実在の日付か確かめます
    const isRealDate = (v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
    };
    const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && isRealDate(v);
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

// 読み取りのたびに GitHub の回数制限を使わないための記録（同じ実行環境の中だけ）。
// 中身は毎回 ETag で確かめるので、古い内容を返すことはありません。変更がなければ (304) 回数に数えられません
// https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api#use-conditional-requests-if-appropriate
const etagCache = new Map();
const MAX_CACHED_FILES = 20;
const BRANCH_TTL_MS = 10 * 60 * 1000;
let defaultBranch = null; // { repo, name, at }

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
    if (!res.ok) {
      console.error(`GitHub ${res.status}: ${(await res.text()).slice(0, 300)}`);
      throw new GitHubError(res.status);
    }
    return res.status === 204 ? null : res.json();
  }
  async function branch() {
    if (env.BRANCH) return env.BRANCH;
    if (defaultBranch?.repo !== repo || Date.now() - defaultBranch.at > BRANCH_TTL_MS) {
      defaultBranch = { repo, name: (await call("")).default_branch, at: Date.now() };
    }
    return defaultBranch.name;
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
      const url = `https://api.github.com/repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`;
      const cached = etagCache.get(url);
      const res = await fetch(url, {
        headers: {
          ...headers,
          Accept: "application/vnd.github.raw+json",
          ...(cached ? { "If-None-Match": cached.etag } : {}),
        },
      });
      if (res.status === 304 && cached) return cached.text;
      if (!res.ok) throw new GitHubError(res.status);
      const text = await res.text();
      const etag = res.headers.get("ETag");
      etagCache.delete(url);
      if (etag) etagCache.set(url, { etag, text });
      if (etagCache.size > MAX_CACHED_FILES) etagCache.delete(etagCache.keys().next().value);
      return text;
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
