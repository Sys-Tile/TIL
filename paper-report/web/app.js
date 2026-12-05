/* 論文レポート PWA
 * GitHub リポジトリの paper-report/reports/ を読み込んで表示します。サーバーは不要です。
 * キーワード編集と手動実行には GitHub のトークンを使います（この端末の localStorage にだけ保存）。
 */
(() => {
  "use strict";

  const BASE_PATH = "paper-report";
  const WORKFLOW = "paper-report.yml";
  const $app = document.getElementById("app");
  const $title = document.getElementById("title");
  const $back = document.getElementById("back");

  // ---------------------------------------------------------------- 設定
  const settings = {
    get owner() { return localStorage.getItem("owner") || "Sys-Tile"; },
    get repo() { return localStorage.getItem("repo") || "TIL"; },
    get branch() { return localStorage.getItem("branch") || ""; },
    get token() { return localStorage.getItem("token") || ""; },
    save(values) {
      for (const [k, v] of Object.entries(values)) {
        if (v) localStorage.setItem(k, v.trim()); else localStorage.removeItem(k);
      }
    },
  };

  // ---------------------------------------------------------------- 表示ユーティリティ
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "#");
  const num = (n) => Number(n || 0).toLocaleString("ja-JP");
  const spinner = () => { $app.innerHTML = '<div class="spinner" role="status" aria-label="読み込み中"></div>'; };
  const setHeader = (title, canBack) => {
    $title.textContent = title;
    $back.hidden = !canBack;
    document.title = title;
  };

  // ---------------------------------------------------------------- データ取得
  const rawUrl = (file) =>
    `https://raw.githubusercontent.com/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/` +
    `${settings.branch ? settings.branch.split("/").map(encodeURIComponent).join("/") : "HEAD"}/${BASE_PATH}/${file}`;

  async function fetchJSON(file) {
    const cacheKey = "cache:" + file;
    try {
      const res = await fetch(rawUrl(file) + `?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`${file} を取得できませんでした (HTTP ${res.status})`);
      const text = await res.text();
      try { localStorage.setItem(cacheKey, text); } catch { /* 容量オーバーは無視 */ }
      return JSON.parse(text);
    } catch (e) {
      const cached = localStorage.getItem(cacheKey);
      if (cached) return JSON.parse(cached); // オフライン時は前回のデータを使う
      throw e;
    }
  }

  const reportCache = new Map();
  async function getReport(id) {
    if (!reportCache.has(id)) reportCache.set(id, await fetchJSON(`reports/${id}.json`));
    return reportCache.get(id);
  }

  // GitHub API（設定の編集・手動実行用）
  async function gh(path, opts = {}) {
    const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    if (settings.token) headers.Authorization = `Bearer ${settings.token}`;
    if (opts.body) headers["Content-Type"] = "application/json";
    const res = await fetch(`https://api.github.com${path}`, { ...opts, headers, cache: "no-store" });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`GitHub API エラー (${res.status}): ${text.slice(0, 160)}`);
    }
    return res.status === 204 ? null : res.json();
  }
  const repoPath = () => `/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}`;
  async function resolvedBranch() {
    if (settings.branch) return settings.branch;
    return (await gh(repoPath())).default_branch;
  }
  const b64decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
  const b64encode = (str) => {
    let bin = "";
    for (const byte of new TextEncoder().encode(str)) bin += String.fromCharCode(byte);
    return btoa(bin);
  };

  // ---------------------------------------------------------------- 画面: 一覧
  async function viewList() {
    setHeader("論文レポート", false);
    spinner();
    let index;
    try {
      index = await fetchJSON("reports/index.json");
    } catch (e) {
      $app.innerHTML = `<p class="error">${esc(e.message)}</p><p class="note">設定画面でリポジトリ名を確認してください。</p>`;
      return;
    }
    const reports = index.reports || [];
    if (!reports.length) {
      $app.innerHTML = '<p class="empty">レポートはまだありません。<br>毎月1日に自動で作成されます。</p>';
      return;
    }
    $app.innerHTML = reports.map((r) => `
      <a class="card" href="#/r/${encodeURIComponent(r.id)}">
        <h2>${esc(r.id)} ${esc(r.theme)}</h2>
        <div class="meta">注目論文 ${num(r.paper_count)} 本 ・ 分析 ${num(r.analyzed)} 件</div>
        ${r.headline ? `<p class="clamp">${esc(r.headline)}</p>` : ""}
      </a>`).join("");
  }

  // ---------------------------------------------------------------- 画面: レポート詳細
  async function viewReport(id, tab) {
    setHeader(id, true);
    spinner();
    let r;
    try { r = await getReport(id); } catch (e) {
      $app.innerHTML = `<p class="error">${esc(e.message)}</p>`;
      return;
    }
    const tabs = [["papers", "論文"], ["trend", "トレンド"], ["stats", "集計"]];
    const current = tabs.some(([k]) => k === tab) ? tab : "papers";
    const body = current === "trend" ? trendHTML(r) : current === "stats" ? statsHTML(r) : papersHTML(r);
    $app.innerHTML = `
      <div class="tabs" role="tablist">
        ${tabs.map(([k, label]) => `<button role="tab" aria-selected="${k === current}" data-tab="${k}">${label}</button>`).join("")}
      </div>
      ${body}`;
    $app.querySelectorAll("[data-tab]").forEach((b) =>
      b.addEventListener("click", () => { location.replace(`#/r/${encodeURIComponent(id)}/${b.dataset.tab}`); }));
  }

  function papersHTML(r) {
    return (r.papers || []).map((p, i) => {
      const s = p.summary;
      return `
        <a class="card" href="#/r/${encodeURIComponent(r.id)}/p/${i}">
          <h2>${i + 1}. ${esc(s?.title_ja || p.title)}</h2>
          <div class="meta">${esc(p.journal)} ・ ${esc(p.published || "")} ・ 被引用 ${num(p.cited_by)}</div>
          ${s ? `<p class="clamp">${esc(s.summary_ja)}</p>` : ""}
        </a>`;
    }).join("") || '<p class="empty">論文はありません</p>';
  }

  function trendHTML(r) {
    const t = r.trend;
    if (!t) return `<p class="empty">トレンドレポートはありません${r.trend_error ? `<br><small>${esc(r.trend_error)}</small>` : ""}</p>`;
    return `
      <div class="card"><h3>概要</h3><p>${esc(t.overview_ja)}</p></div>
      <div class="section-title">主なトレンド</div>
      ${(t.trends || []).map((x) => `<div class="card"><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p></div>`).join("")}
      ${t.emerging_topics?.length ? `<div class="card"><h3>新しく目立ち始めたテーマ</h3>
        ${t.emerging_topics.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>` : ""}
      <div class="card"><h3>前月との比較</h3><p>${esc(t.change_from_last_month_ja)}</p></div>
      <div class="card"><h3>注意点</h3><p class="note">${esc(t.caveats_ja)}</p></div>`;
  }

  function bars(pairs) {
    const max = Math.max(1, ...pairs.map(([, c]) => c));
    return pairs.map(([name, c]) => `
      <div class="barrow"><span>${esc(name)}</span>
        <div class="track"><div class="fill" style="width:${(c / max) * 100}%"></div></div>
        <span class="num">${num(c)}</span></div>`).join("");
  }
  const rows = (pairs) => pairs.map(([n, c]) => `<div class="row"><span>${esc(n)}</span><span>${num(c)}</span></div>`).join("");

  function statsHTML(r) {
    const st = r.stats || {};
    const full = st.full || {};
    const hits = st.source_hits || {};
    let html = `
      <div class="card">
        <div class="row"><span>対象期間</span><span>${esc(r.period?.from)} 〜 ${esc(r.period?.to)}</span></div>
        <div class="row"><span>PubMed ヒット</span><span>${num(hits.pubmed)}</span></div>
        <div class="row"><span>OpenAlex ヒット</span><span>${num(hits.openalex)}</span></div>
        <div class="row"><span>分析した候補（関連度上位）</span><span>${num(st.analyzed)}</span></div>
      </div>`;
    if (full.keyword_counts_openalex || full.keyword_counts_pubmed) {
      const kws = r.keywords || [];
      html += `<div class="section-title">キーワード別の件数（ヒット全件・OpenAlex）</div>
        <div class="card">${bars(kws.map((k) => [k, full.keyword_counts_openalex?.[k] || 0]))}</div>
        <div class="section-title">キーワード別の件数（ヒット全件・PubMed）</div>
        <div class="card">${bars(kws.map((k) => [k, full.keyword_counts_pubmed?.[k] || 0]))}</div>`;
    }
    for (const [label, key] of [["著者の所属国", "top_countries"], ["掲載誌", "top_journals"], ["キーワード", "top_keywords"]]) {
      if (full[key]?.length) html += `<div class="section-title">${label}（ヒット全件・上位）</div><div class="card">${bars(full[key].slice(0, 10))}</div>`;
    }
    if (st.top_terms?.length) html += `<div class="section-title">よく出る用語（関連度上位の候補から）</div><div class="card">${rows(st.top_terms.slice(0, 20))}</div>`;
    return html;
  }

  // ---------------------------------------------------------------- 画面: 論文詳細
  async function viewPaper(id, idx) {
    setHeader("論文", true);
    spinner();
    let r;
    try { r = await getReport(id); } catch (e) { $app.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
    const p = (r.papers || [])[Number(idx)];
    if (!p) { $app.innerHTML = '<p class="empty">論文が見つかりません</p>'; return; }
    const s = p.summary;
    const d = p.score_detail || {};
    $app.innerHTML = `
      <div class="card">
        <h2>${esc(s?.title_ja || p.title)}</h2>
        <p class="meta"><i>${esc(p.title)}</i></p>
        <div class="row"><span>雑誌</span><span>${esc(p.journal)}</span></div>
        <div class="row"><span>発行日</span><span>${esc(p.published || "不明")}</span></div>
        <div class="row"><span>被引用数</span><span>${num(p.cited_by)}</span></div>
        ${p.authors?.length ? `<div class="row"><span>著者</span><span>${esc(p.authors.join(", "))}</span></div>` : ""}
      </div>
      <a class="btn" href="${safeUrl(p.url)}" target="_blank" rel="noopener">論文を開く</a>
      ${p.pubmed_url ? `<a class="btn secondary" href="${safeUrl(p.pubmed_url)}" target="_blank" rel="noopener">PubMed で開く</a>` : ""}
      ${s ? `
        <div class="card"><h3>要約</h3><p>${esc(s.summary_ja)}</p></div>
        <div class="card"><h3>主な知見</h3><ul class="findings">${(s.key_findings_ja || []).map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>
        <div class="card"><h3>方法</h3><p>${esc(s.method_ja)}</p></div>
        <div class="card"><h3>意義</h3><p>${esc(s.significance_ja)}</p></div>`
        : '<div class="card"><p class="note">要約を作成できませんでした。原文をご確認ください。</p></div>'}
      ${p.abstract ? `<div class="card"><details><summary>原文アブストラクト</summary><p class="abstract">${esc(p.abstract)}</p></details></div>` : ""}
      <div class="card">
        <h3>選定スコア</h3>
        <div class="row"><span>新しさ</span><span>${Number(d.recency || 0).toFixed(2)}</span></div>
        <div class="row"><span>キーワード</span><span>${Number(d.keyword || 0).toFixed(2)}</span></div>
        <div class="row"><span>引用数</span><span>${Number(d.citations || 0).toFixed(2)}</span></div>
        <p class="note">一致: ${esc((d.matched_keywords || []).join(", "))}</p>
      </div>`;
  }

  // ---------------------------------------------------------------- 画面: 設定
  async function viewSettings() {
    setHeader("設定", true);
    $app.innerHTML = `
      <div class="section-title">リポジトリ</div>
      <div class="card">
        <label>オーナー<input type="text" id="s-owner" autocapitalize="off" autocomplete="off" value="${esc(settings.owner)}"></label>
        <label>リポジトリ<input type="text" id="s-repo" autocapitalize="off" autocomplete="off" value="${esc(settings.repo)}"></label>
        <label>ブランチ（空欄で既定ブランチ）<input type="text" id="s-branch" autocapitalize="off" autocomplete="off" value="${esc(settings.branch)}"></label>
        <label>GitHub トークン（キーワード変更・手動実行に使用）<input type="password" id="s-token" autocomplete="off" value="${esc(settings.token)}"></label>
        <p class="note">閲覧だけならトークンは不要です。使う場合は、このリポジトリだけに Contents と Actions の Read and write を付けた Fine-grained token にし、有効期限を短めにしてください。トークンはこの端末のブラウザにだけ保存されます。</p>
        <button class="btn" id="s-save">保存</button>
      </div>
      <div class="section-title">テーマとキーワード</div>
      <div class="card" id="cfg"><p class="note">読み込み中…</p></div>
      <div class="section-title">手動実行</div>
      <div class="card">
        <button class="btn secondary" id="s-run">今すぐレポートを作成</button>
        <p class="note">GitHub Actions で実行され、数分後に一覧に表示されます（同じ月のレポートは作り直されます）。</p>
      </div>
      <p id="s-msg" class="note" role="status"></p>`;
    const msg = (t, isErr) => { const el = document.getElementById("s-msg"); el.textContent = t; el.className = isErr ? "error" : "note"; };
    const saveRepo = () => settings.save({
      owner: document.getElementById("s-owner").value,
      repo: document.getElementById("s-repo").value,
      branch: document.getElementById("s-branch").value,
      token: document.getElementById("s-token").value,
    });
    document.getElementById("s-save").addEventListener("click", () => { saveRepo(); reportCache.clear(); msg("保存しました"); loadConfig(); });
    document.getElementById("s-run").addEventListener("click", async (ev) => {
      saveRepo();
      if (!settings.token) { msg("手動実行にはトークンが必要です", true); return; }
      ev.target.disabled = true;
      try {
        const ref = await resolvedBranch();
        await gh(`${repoPath()}/actions/workflows/${WORKFLOW}/dispatches`, { method: "POST", body: JSON.stringify({ ref }) });
        msg("レポート作成を開始しました。数分後に一覧を開き直してください。");
      } catch (e) { msg(e.message, true); } finally { ev.target.disabled = false; }
    });

    let config = null;
    let sha = "";
    async function loadConfig() {
      const box = document.getElementById("cfg");
      try {
        const ref = settings.branch ? `?ref=${encodeURIComponent(settings.branch)}` : "";
        const meta = await gh(`${repoPath()}/contents/${BASE_PATH}/config.json${ref}`);
        sha = meta.sha;
        config = JSON.parse(b64decode(meta.content));
        renderConfig();
      } catch (e) {
        // 未認証でも読めますが、失敗したら raw から表示だけします
        try { config = await fetchJSON("config.json"); sha = ""; renderConfig(); }
        catch { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
      }
    }
    function renderConfig() {
      const box = document.getElementById("cfg");
      box.innerHTML = `
        <label>テーマ<input type="text" id="c-theme" value="${esc(config.theme)}"></label>
        <div>${config.keywords.map((k, i) => `<span class="chip">${esc(k)}<button aria-label="${esc(k)} を削除" data-del="${i}">×</button></span>`).join("")}</div>
        <label>キーワードを追加（英語推奨）<input type="text" id="c-new" autocapitalize="off" placeholder="例: black carbon"></label>
        <button class="btn secondary" id="c-add">追加</button>
        <label>要約する本数<input type="number" id="c-topn" min="1" max="20" value="${Number(config.top_n) || 10}"></label>
        <button class="btn" id="c-save">キーワードを GitHub に保存</button>`;
      box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
        config.keywords.splice(Number(b.dataset.del), 1); renderConfig();
      }));
      document.getElementById("c-add").addEventListener("click", () => {
        const k = document.getElementById("c-new").value.trim();
        if (k && !config.keywords.includes(k)) config.keywords.push(k);
        config.theme = document.getElementById("c-theme").value;
        renderConfig();
      });
      document.getElementById("c-save").addEventListener("click", async (ev) => {
        saveRepo();
        if (!settings.token) { msg("キーワードの保存にはトークンが必要です", true); return; }
        if (!config.keywords.length) { msg("キーワードを1つ以上設定してください", true); return; }
        config.theme = document.getElementById("c-theme").value;
        config.top_n = Math.min(20, Math.max(1, Number(document.getElementById("c-topn").value) || 10));
        ev.target.disabled = true;
        try {
          if (!sha) {
            const ref = settings.branch ? `?ref=${encodeURIComponent(settings.branch)}` : "";
            sha = (await gh(`${repoPath()}/contents/${BASE_PATH}/config.json${ref}`)).sha;
          }
          const branch = await resolvedBranch();
          await gh(`${repoPath()}/contents/${BASE_PATH}/config.json`, {
            method: "PUT",
            body: JSON.stringify({
              message: "Update paper report keywords",
              content: b64encode(JSON.stringify(config, null, 2) + "\n"),
              sha, branch,
            }),
          });
          msg("保存しました。次回のレポートから反映されます。");
          await loadConfig();
        } catch (e) { msg(e.message, true); } finally { ev.target.disabled = false; }
      });
    }
    loadConfig();
  }

  // ---------------------------------------------------------------- ルーティング
  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    window.scrollTo(0, 0);
    if (parts[0] === "settings") return viewSettings();
    if (parts[0] === "r" && parts[1]) {
      if (parts[2] === "p") return viewPaper(parts[1], parts[3]);
      return viewReport(parts[1], parts[2]);
    }
    return viewList();
  }
  $back.addEventListener("click", () => {
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    if (parts[0] === "r" && parts[2] === "p") location.hash = `#/r/${parts[1]}`;
    else location.hash = "#/";
  });
  document.getElementById("settings-btn").addEventListener("click", () => { location.hash = "#/settings"; });
  window.addEventListener("hashchange", route);
  route();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => { /* 未対応環境は無視 */ });
  }
})();
