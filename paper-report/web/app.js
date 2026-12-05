/* 論文レポート PWA
 * GitHub リポジトリの paper-report/reports/ を読み込んで表示します。
 * キーワード編集と手動実行は、名前とパスワードで Cloudflare Worker に依頼します
 * （GitHub のトークンは Worker 側だけが持ち、このアプリには置きません）。
 */
(() => {
  "use strict";

  const BASE_PATH = "paper-report";
  // 変更用 Cloudflare Worker の URL（デプロイ後に設定画面で入力するか、ここに書いておきます）
  const DEFAULT_WORKER_URL = "https://paper-report.sys-tile.workers.dev";
  const $app = document.getElementById("app");
  const $title = document.getElementById("title");
  const $back = document.getElementById("back");

  // ---------------------------------------------------------------- 設定
  const settings = {
    get owner() { return localStorage.getItem("owner") || "Sys-Tile"; },
    get repo() { return localStorage.getItem("repo") || "TIL"; },
    get branch() { return localStorage.getItem("branch") || ""; },
    get worker() { return localStorage.getItem("worker") || DEFAULT_WORKER_URL; },
    get name() { return localStorage.getItem("name") || ""; },
    save(values) {
      for (const [k, v] of Object.entries(values)) {
        if (v) localStorage.setItem(k, v.trim()); else localStorage.removeItem(k);
      }
    },
  };

  localStorage.removeItem("token"); // 旧版で保存していたトークンを消す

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

  // 変更用 Worker（パスワードで認証し、GitHub への反映は Worker が行う）
  async function callWorker(action, payload) {
    if (!settings.worker) throw new Error("設定画面で「変更用サーバーのURL」を入力してください");
    let res;
    try {
      res = await fetch(`${settings.worker.replace(/\/+$/, "")}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
    } catch {
      throw new Error("変更用サーバーに接続できませんでした。URL とネットワークを確認してください");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `エラーが発生しました (HTTP ${res.status})`);
    return data;
  }

  // 画面下に一時的に出す通知（どこまでスクロールしていても見えるように）
  let toastTimer;
  function toast(text, isErr) {
    const el = document.getElementById("toast");
    el.textContent = text;
    el.className = isErr ? "error" : "";
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, isErr ? 6000 : 3500);
  }

  // 名前とパスワードを尋ねるダイアログ。キャンセルなら null
  function askCredentials(title, desc) {
    const dlg = document.getElementById("auth-dialog");
    document.getElementById("auth-title").textContent = title;
    document.getElementById("auth-desc").textContent = desc;
    document.getElementById("auth-name").value = settings.name;
    document.getElementById("auth-pw").value = "";
    return new Promise((resolve) => {
      dlg.addEventListener("close", function onClose() {
        dlg.removeEventListener("close", onClose);
        const name = document.getElementById("auth-name").value.trim();
        const password = document.getElementById("auth-pw").value;
        document.getElementById("auth-pw").value = "";
        if (dlg.returnValue !== "ok" || !name || !password) return resolve(null);
        settings.save({ name });
        resolve({ name, password });
      });
      dlg.showModal();
      (settings.name ? document.getElementById("auth-pw") : document.getElementById("auth-name")).focus();
    });
  }

  // レポートの取り直し（GitHub Actions の手動実行）
  async function rerunReport(button) {
    const cred = await askCredentials("レポートを取り直す",
      "今月のレポートを最新の設定で作り直します。登録された人だけが実行できます。");
    if (!cred) return;
    const label = button?.textContent;
    if (button) { button.disabled = true; button.textContent = "依頼中…"; }
    try {
      await callWorker("run", cred);
      toast("レポートの取り直しを開始しました。5分ほどで反映されます");
    } catch (e) {
      toast(e.message, true);
    } finally {
      if (button) { button.disabled = false; button.textContent = label; }
    }
  }
  const rerunButtonHTML = '<button class="btn secondary rerun" data-rerun>レポートを取り直す</button>';
  const bindRerun = () => $app.querySelectorAll("[data-rerun]").forEach((b) =>
    b.addEventListener("click", () => rerunReport(b)));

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
      $app.innerHTML = '<p class="empty">レポートはまだありません。<br>毎月1日に自動で作成されます。</p>' + rerunButtonHTML;
      bindRerun();
      return;
    }
    $app.innerHTML = rerunButtonHTML + reports.map((r) => `
      <a class="card" href="#/r/${encodeURIComponent(r.id)}">
        <h2>${esc(r.id)} ${esc(r.theme)}</h2>
        <div class="meta">注目論文 ${num(r.paper_count)} 本 ・ 分析 ${num(r.analyzed)} 件</div>
        ${r.headline ? `<p class="clamp">${esc(r.headline)}</p>` : ""}
      </a>`).join("");
    bindRerun();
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
      ${body}
      ${rerunButtonHTML}`;
    bindRerun();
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
      <div class="section-title">変更する人の確認</div>
      <div class="card">
        <p class="note">キーワードの変更と手動作成は、登録された人だけができます。閲覧には不要です。</p>
        <label>名前<input type="text" id="a-name" autocapitalize="off" autocomplete="username" value="${esc(settings.name)}"></label>
        <label>パスワード<input type="password" id="a-pw" autocomplete="current-password"></label>
        <p class="note">パスワードはこのアプリには保存しません。共用の端末では、iPhone のパスワード保存も使わないでください。</p>
      </div>
      <div class="section-title">テーマとキーワード</div>
      <div class="card" id="cfg"><p class="note">読み込み中…</p></div>
      <div class="section-title">レポートの取り直し</div>
      <div class="card">
        <button class="btn secondary" id="s-run">レポートを取り直す</button>
        <p class="note">GitHub Actions で実行され、数分後に一覧に表示されます（同じ月のレポートは作り直されます）。</p>
      </div>
      <p id="s-msg" class="note" role="status"></p>
      <details class="card">
        <summary>接続先（通常は変更不要）</summary>
        <label>変更用サーバーのURL<input type="text" id="s-worker" autocapitalize="off" autocomplete="off" placeholder="https://paper-report.xxxx.workers.dev" value="${esc(settings.worker)}"></label>
        <label>オーナー<input type="text" id="s-owner" autocapitalize="off" autocomplete="off" value="${esc(settings.owner)}"></label>
        <label>リポジトリ<input type="text" id="s-repo" autocapitalize="off" autocomplete="off" value="${esc(settings.repo)}"></label>
        <label>ブランチ（空欄で既定ブランチ）<input type="text" id="s-branch" autocapitalize="off" autocomplete="off" value="${esc(settings.branch)}"></label>
        <button class="btn" id="s-save">保存</button>
      </details>`;
    const msg = (t, isErr) => {
      const el = document.getElementById("s-msg"); el.textContent = t; el.className = isErr ? "error" : "note";
      toast(t, isErr);
    };
    // 上の欄に入力があればそれを使い、なければダイアログで尋ねる
    const credentials = async () => {
      const name = document.getElementById("a-name").value.trim();
      const password = document.getElementById("a-pw").value;
      if (name && password) { settings.save({ name }); return { name, password }; }
      return askCredentials("キーワードを保存", "登録された人だけが変更できます。");
    };
    document.getElementById("s-save").addEventListener("click", () => {
      settings.save({
        worker: document.getElementById("s-worker").value,
        owner: document.getElementById("s-owner").value,
        repo: document.getElementById("s-repo").value,
        branch: document.getElementById("s-branch").value,
      });
      reportCache.clear();
      msg("保存されました");
      loadConfig();
    });
    document.getElementById("s-run").addEventListener("click", (ev) => rerunReport(ev.target));

    let config = null;
    // 設定は raw.githubusercontent.com だと数分古い内容が返ることがあり、古い設定のまま保存すると
    // 直前の変更を上書きしてしまうため、GitHub API から毎回最新を読みます（公開リポジトリなので認証不要）。
    async function loadConfig() {
      const box = document.getElementById("cfg");
      box.innerHTML = '<p class="note">最新の設定を読み込み中…</p>';
      try {
        const ref = settings.branch ? `?ref=${encodeURIComponent(settings.branch)}` : "";
        const res = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${BASE_PATH}/config.json${ref}`,
          { headers: { Accept: "application/vnd.github.raw+json" }, cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        config = await res.json();
        renderConfig();
      } catch (e) {
        config = null;
        box.innerHTML = `<p class="error">最新の設定を読み込めませんでした（${esc(e.message)}）。古い設定で上書きしないよう、編集を止めています。少し待ってから開き直してください。</p>
          <button class="btn secondary" id="c-retry">読み込み直す</button>`;
        document.getElementById("c-retry").addEventListener("click", loadConfig);
      }
    }
    function renderConfig() {
      const box = document.getElementById("cfg");
      box.innerHTML = `
        <label>テーマ（レポートの見出しに使います）<input type="text" id="c-theme" value="${esc(config.theme)}"></label>
        <p class="note">テーマとキーワードの変更は、次に作られるレポートから反映されます。すぐ確かめたいときは「レポートを取り直す」を押してください。検索にはキーワードだけが使われます。</p>
        <div>${config.keywords.map((k, i) => `<span class="chip">${esc(k)}<button aria-label="${esc(k)} を削除" data-del="${i}">×</button></span>`).join("")}</div>
        <label>キーワードを追加（英語推奨）<input type="text" id="c-new" autocapitalize="off" placeholder="例: black carbon"></label>
        <button class="btn secondary" id="c-add">追加</button>
        <label>要約する本数<input type="number" id="c-topn" min="1" max="20" value="${Number(config.top_n) || 10}"></label>
        <button class="btn" id="c-save">変更を保存</button>`;
      // 再描画の前に、入力中のテーマと本数を取り込んでおく（消えないように）
      const syncFields = () => {
        config.theme = document.getElementById("c-theme").value;
        config.top_n = Math.min(20, Math.max(1, Number(document.getElementById("c-topn").value) || 10));
      };
      box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
        syncFields(); config.keywords.splice(Number(b.dataset.del), 1); renderConfig();
      }));
      document.getElementById("c-add").addEventListener("click", () => {
        syncFields();
        const k = document.getElementById("c-new").value.trim();
        if (k && !config.keywords.includes(k)) config.keywords.push(k);
        renderConfig();
      });
      document.getElementById("c-save").addEventListener("click", async (ev) => {
        if (!config.keywords.length) { msg("キーワードを1つ以上設定してください", true); return; }
        config.theme = document.getElementById("c-theme").value;
        config.top_n = Math.min(20, Math.max(1, Number(document.getElementById("c-topn").value) || 10));
        const cred = await credentials();
        if (!cred) return;
        ev.target.disabled = true;
        ev.target.textContent = "保存中…";
        try {
          const res = await callWorker("config", {
            ...cred,
            config: { theme: config.theme, keywords: config.keywords, top_n: config.top_n },
          });
          config = res.config;
          try { localStorage.setItem("cache:config.json", JSON.stringify(config)); } catch { /* 無視 */ }
          renderConfig();
          msg("保存されました。次回のレポートから反映されます");
        } catch (e) { msg(e.message, true); } finally {
          const b = document.getElementById("c-save");
          if (b) { b.disabled = false; b.textContent = "変更を保存"; }
        }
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
