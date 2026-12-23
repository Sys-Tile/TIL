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
  // レポートの ID は YYYY-MM か range_開始_終了 の2種類だけ。URL の # 以降は誰でも作れるので、
  // "../" などを使って別のリポジトリのファイルを読み込ませるリンクを、ここで断ります
  const isReportId = (id) => /^(\d{4}-\d{2}|range_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2})$/.test(id || "");
  // パスワードの送り先。ページの CSP（index.html）と同じ範囲に絞ります
  const isWorkerUrl = (u) => {
    try {
      const url = new URL(u);
      return url.protocol === "https:" && url.hostname.endsWith(".workers.dev") && !url.username && !url.password;
    } catch { return false; }
  };
  const num = (n) => Number(n || 0).toLocaleString("ja-JP");
  const spinner = () => { $app.innerHTML = '<div class="spinner" role="status" aria-label="読み込み中"></div>'; };
  const setHeader = (title, canBack) => {
    $title.textContent = title;
    $back.hidden = !canBack;
    document.title = title;
  };

  // ---------------------------------------------------------------- お気に入り
  // この端末のブラウザ（localStorage）に保存します。端末どうしでは同期しません。
  const FAV_KEY = "favorites";
  const loadFavs = () => {
    try { return JSON.parse(localStorage.getItem(FAV_KEY) || "{}"); } catch { return {}; }
  };
  const saveFavs = (f) => localStorage.setItem(FAV_KEY, JSON.stringify(f));
  const favKey = (p) => p.key || p.url || p.title;
  const isFav = (p) => favKey(p) in loadFavs();
  // 一覧にある情報だけで後から開けるよう、タイトル・URL・要約の冒頭などを一緒に保存します
  const favEntry = (p, reportId, index) => ({
    key: favKey(p), title: p.title, title_ja: p.summary?.title_ja || "", url: p.url,
    pubmed_url: p.pubmed_url || null, journal: p.journal, published: p.published,
    summary: (p.summary?.summary_ja || "").slice(0, 300),
    report_id: reportId, index: index ?? null, added_at: new Date().toISOString(),
  });
  // カードに付ける☆ボタン。押した論文の情報は data-fav に JSON で持たせます
  const favButton = (p, reportId, index) => {
    const on = isFav(p);
    return `<button class="fav ${on ? "on" : ""}" aria-pressed="${on}" aria-label="お気に入り"
      data-fav="${esc(JSON.stringify(favEntry(p, reportId, index)))}">${on ? "★" : "☆"}</button>`;
  };
  function toggleFav(btn) {
    const entry = JSON.parse(btn.dataset.fav);
    const favs = loadFavs();
    const on = !(entry.key in favs);
    if (on) favs[entry.key] = entry; else delete favs[entry.key];
    try { saveFavs(favs); } catch { toast("お気に入りを保存できませんでした", true); return; }
    // 同じ論文のボタンがほかにもあればそろえる
    $app.querySelectorAll("[data-fav]").forEach((b) => {
      if (JSON.parse(b.dataset.fav).key !== entry.key) return;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
      b.textContent = b.dataset.label ? (on ? "★ お気に入りから外す" : "☆ お気に入りに追加") : (on ? "★" : "☆");
    });
    toast(on ? "お気に入りに追加しました" : "お気に入りから外しました");
  }
  // カード（リンク）の中のボタンを押してもリンク先に移動しないよう、まとめて処理します
  document.getElementById("app").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-fav]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    toggleFav(btn);
  });

  // ---------------------------------------------------------------- データ取得
  const rawUrl = (file) =>
    `https://raw.githubusercontent.com/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/` +
    `${settings.branch ? settings.branch.split("/").map(encodeURIComponent).join("/") : "HEAD"}/${BASE_PATH}/${file}`;

  const apiUrl = (file) =>
    `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}/contents/${BASE_PATH}/${file}` +
    (settings.branch ? `?ref=${encodeURIComponent(settings.branch)}` : "");

  // 最新を読む順番: 1) 変更用 Worker の /read（GitHub トークンで読むので回数制限にほぼ当たらない）
  // 2) GitHub API（未認証は1時間60回まで） 3) raw.githubusercontent.com（最大5分ほど古いことがある）
  // allowStale=false のとき（設定の編集）は、古いかもしれない 3) を使いません。
  async function fetchFresh(file, allowStale = true) {
    if (isWorkerUrl(settings.worker)) {
      try {
        const res = await fetch(`${settings.worker.replace(/\/+$/, "")}/read?file=${encodeURIComponent(file)}`, { cache: "no-store" });
        if (res.ok) return await res.text();
        if (res.status === 404) throw new Error(`${file} が見つかりません (HTTP 404)`);
      } catch (e) {
        if (String(e.message).includes("404")) throw e;
      }
    }
    try {
      const res = await fetch(apiUrl(file), { headers: { Accept: "application/vnd.github.raw+json" }, cache: "no-store" });
      if (res.ok) return await res.text();
      if (res.status === 404) throw new Error(`${file} が見つかりません (HTTP 404)`);
    } catch (e) {
      if (String(e.message).includes("404")) throw e;
    }
    if (!allowStale) throw new Error("GitHub の読み込み回数の上限に達しました (HTTP 403)。最大1時間ほどで回復します");
    const res = await fetch(rawUrl(file) + `?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`${file} を取得できませんでした (HTTP ${res.status})`);
    return await res.text();
  }

  async function fetchJSON(file) {
    const cacheKey = "cache:" + file;
    try {
      const text = await fetchFresh(file);
      try { localStorage.setItem(cacheKey, text); } catch { /* 容量オーバーは無視 */ }
      return JSON.parse(text);
    } catch (e) {
      const cached = localStorage.getItem(cacheKey);
      if (cached) return JSON.parse(cached); // オフライン時は前回のデータを使う
      throw e;
    }
  }

  // 同じレポートの画面を行き来するときだけ使う短期キャッシュ（取り直し後に古いものを出さないよう30秒で捨てる）
  const reportCache = new Map();
  async function getReport(id) {
    if (!isReportId(id)) throw new Error("レポートの指定が正しくありません");
    const hit = reportCache.get(id);
    if (hit && Date.now() - hit.at < 30000) return hit.data;
    const data = await fetchJSON(`reports/${id}.json`);
    reportCache.set(id, { at: Date.now(), data });
    return data;
  }

  // 変更用 Worker（パスワードで認証し、GitHub への反映は Worker が行う）
  async function callWorker(action, payload) {
    if (!isWorkerUrl(settings.worker)) throw new Error("設定画面の「変更用サーバーのURL」を https://〜.workers.dev の形にしてください");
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

  // 期間指定のレポートは ID ではなく期間で表示します
  const reportLabel = (r) => (String(r.id).startsWith("range_") && r.period
    ? `${r.period.from}〜${r.period.to}` : r.id);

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
        <h2>${esc(reportLabel(r))} ${esc(r.theme)}</h2>
        <div class="meta">注目論文 ${num(r.paper_count)} 本 ・ 分析 ${num(r.analyzed)} 件</div>
        ${r.headline ? `<p class="clamp">${esc(r.headline)}</p>` : ""}
      </a>`).join("");
    bindRerun();
  }

  // ---------------------------------------------------------------- 画面: レポート詳細
  async function viewReport(id, tab) {
    setHeader(id.startsWith("range_") ? "期間指定" : id, true);
    spinner();
    let r;
    try { r = await getReport(id); } catch (e) {
      $app.innerHTML = `<p class="error">${esc(e.message)}</p>`;
      return;
    }
    const tabs = [["papers", "論文"], ["hits", "一覧"], ["trend", "トレンド"], ["stats", "集計"]];
    const current = tabs.some(([k]) => k === tab) ? tab : "papers";
    const body = current === "trend" ? trendHTML(r) : current === "stats" ? statsHTML(r)
      : current === "hits" ? hitsHTML(r) : papersHTML(r);
    $app.innerHTML = `
      <div class="tabs" role="tablist">
        ${tabs.map(([k, label]) => `<button role="tab" aria-selected="${k === current}" data-tab="${k}">${label}</button>`).join("")}
      </div>
      ${body}
      ${rerunButtonHTML}`;
    // CSP で style 属性を禁止しているので、棒の長さはスクリプトから付けます
    $app.querySelectorAll("[data-width]").forEach((el) => { el.style.width = `${el.dataset.width}%`; });
    bindRerun();
    const filter = document.getElementById("h-filter");
    if (filter) filter.addEventListener("input", () => {
      const t = filter.value.trim().toLowerCase();
      let shown = 0;
      $app.querySelectorAll("[data-hit]").forEach((el) => {
        const ok = !t || el.dataset.hit.includes(t);
        el.hidden = !ok;
        if (ok) shown++;
      });
      document.getElementById("h-count").textContent = shown;
    });
    $app.querySelectorAll("[data-tab]").forEach((b) =>
      b.addEventListener("click", () => { location.replace(`#/r/${encodeURIComponent(id)}/${b.dataset.tab}`); }));
  }

  function papersHTML(r) {
    return (r.papers || []).map((p, i) => {
      const s = p.summary;
      return `
        <a class="card has-fav" href="#/r/${encodeURIComponent(r.id)}/p/${i}">
          ${favButton(p, r.id, i)}
          <h2>${i + 1}. ${esc(s?.title_ja || p.title)}</h2>
          <div class="meta">${esc(p.journal)} ・ ${esc(p.published || "")} ・ 被引用 ${num(p.cited_by)}</div>
          ${s ? `<p class="clamp">${esc(s.summary_ja)}</p>` : ""}
        </a>`;
    }).join("") || '<p class="empty">論文はありません</p>';
  }

  const STUDY_SHORT = { animal: "動物実験", human: "ヒト研究", in_vitro: "細胞実験" };
  function hitHTML(h, reportId) {
    return `
        <a class="card hit has-fav" href="${safeUrl(h.url)}" target="_blank" rel="noopener"
           data-hit="${esc(`${h.title} ${h.journal}`.toLowerCase())}">
          ${favButton(h, reportId, null)}
          <h3>${h.summarized ? "★ " : ""}${esc(h.title)}</h3>
          <div class="meta">${esc([h.journal, h.published, `被引用 ${num(h.cited_by)}`,
            (h.study_types || []).map((t) => STUDY_SHORT[t] || t).join("、")].filter(Boolean).join(" ・ "))}</div>
          ${h.excluded ? `<div class="meta">要約対象外: ${esc(h.excluded)}</div>` : ""}
        </a>`;
  }
  function hitsHTML(r) {
    const hits = r.hits;
    if (!hits) return '<p class="empty">このレポートには一覧がありません。<br>取り直すと作られます。</p>';
    if (!hits.length) return '<p class="empty">ヒットした論文はありませんでした</p>';
    const hitsTotal = r.stats?.source_hits || {};
    const main = hits.filter((h) => !h.excluded);
    const weak = hits.filter((h) => h.excluded);
    return `
      <p class="note">検索で取り込んだ論文の一覧です（PubMed ${num(hitsTotal.pubmed_fetched)} 件 / OpenAlex ${num(hitsTotal.openalex_fetched)} 件を重複除去、最大500件）。
        ヒット件数（PubMed ${num(hitsTotal.pubmed)} 件 / OpenAlex ${num(hitsTotal.openalex)} 件）が取り込み数より多いときは、関連度の高いものだけです。★は要約した論文です。</p>
      <label>絞り込み<input type="text" id="h-filter" autocapitalize="off" placeholder="タイトル・雑誌名で絞り込み"></label>
      <p class="note"><span id="h-count">${hits.length}</span> 件</p>
      <div class="section-title">条件に合う論文（${main.length}）</div>
      ${main.map((h) => hitHTML(h, r.id)).join("") || '<p class="note">ありません</p>'}
      ${weak.length ? `<div class="section-title">条件に弱く一致した論文（${weak.length}）</div>
        <p class="note">キーワードがアブストラクトに1回出るだけなど、テーマから外れている可能性が高いため要約の候補から外した論文です。</p>
        ${weak.map((h) => hitHTML(h, r.id)).join("")}` : ""}`;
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
        <div class="track"><div class="fill" data-width="${(Number(c) / max) * 100}"></div></div>
        <span class="num">${num(c)}</span></div>`).join("");
  }
  const rows = (pairs) => pairs.map(([n, c]) => `<div class="row"><span>${esc(n)}</span><span>${num(c)}</span></div>`).join("");

  function statsHTML(r) {
    const st = r.stats || {};
    const full = st.full || {};
    const hits = st.source_hits || {};
    let html = `
      <div class="card">
        ${r.query?.text ? `<div class="row"><span>検索条件</span><span>${esc(r.query.text)}</span></div>` : ""}
        <div class="row"><span>対象期間</span><span>${esc(r.period?.from)} 〜 ${esc(r.period?.to)}</span></div>
        <div class="row"><span>PubMed ヒット</span><span>${num(hits.pubmed)}</span></div>
        <div class="row"><span>OpenAlex ヒット</span><span>${num(hits.openalex)}</span></div>
        <div class="row"><span>分析した候補（関連度上位）</span><span>${num(st.analyzed)}</span></div>
      </div>`;
    if (full.keyword_counts_openalex || full.keyword_counts_pubmed) {
      const kws = Object.keys(full.keyword_counts_openalex || full.keyword_counts_pubmed || {});
      html += `<div class="section-title">キーワード別の件数（ヒット全件・OpenAlex）</div>
        <div class="card">${bars(kws.map((k) => [k, full.keyword_counts_openalex?.[k] || 0]))}</div>
        <div class="section-title">キーワード別の件数（ヒット全件・PubMed）</div>
        <div class="card">${bars(kws.map((k) => [k, full.keyword_counts_pubmed?.[k] || 0]))}</div>`;
    }
    for (const [label, key] of [["著者の所属国", "top_countries"], ["掲載誌", "top_journals"], ["キーワード", "top_keywords"]]) {
      if (full[key]?.length) html += `<div class="section-title">${label}（ヒット全件・上位）</div><div class="card">${bars(full[key].slice(0, 10))}</div>`;
    }
    if (st.study_types && Object.values(st.study_types).some((v) => v)) {
      html += `<div class="section-title">研究の種類（推定・関連度上位の候補から）</div><div class="card">${bars(Object.entries(st.study_types))}</div>`;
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
        ${p.study_types?.length ? `<div class="row"><span>研究の種類（推定）</span><span>${esc(p.study_types.map((t) => ({ animal: "動物実験", human: "ヒト研究", in_vitro: "細胞実験" })[t] || t).join("、"))}</span></div>` : ""}
        ${p.authors?.length ? `<div class="row"><span>著者</span><span>${esc(p.authors.join(", "))}</span></div>` : ""}
      </div>
      <a class="btn" href="${safeUrl(p.url)}" target="_blank" rel="noopener">論文を開く</a>
      <button class="btn secondary fav-wide ${isFav(p) ? "on" : ""}" data-label="1" aria-pressed="${isFav(p)}"
        data-fav="${esc(JSON.stringify(favEntry(p, id, Number(idx))))}">${isFav(p) ? "★ お気に入りから外す" : "☆ お気に入りに追加"}</button>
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
      const worker = document.getElementById("s-worker").value.trim();
      if (worker && !isWorkerUrl(worker)) { msg("変更用サーバーのURLは https://〜.workers.dev の形で入力してください", true); return; }
      settings.save({
        worker,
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
        config = JSON.parse(await fetchFresh("config.json", false));
        renderConfig();
      } catch (e) {
        config = null;
        box.innerHTML = `<p class="error">最新の設定を読み込めませんでした（${esc(e.message)}）。古い設定で上書きしないよう、編集を止めています。少し待ってから開き直してください。</p>
          <button class="btn secondary" id="c-retry">読み込み直す</button>`;
        document.getElementById("c-retry").addEventListener("click", loadConfig);
      }
    }
    const STUDY_LABELS = { animal: "動物実験", human: "ヒト研究（疫学・臨床）", in_vitro: "細胞実験（in vitro）" };
    const MODE_LABELS = { only: "これだけ集める", prefer: "優先する", exclude: "除外する" };
    function queryText(c) {
      const any = c.keywords || [];
      const all = c.required_keywords || [];
      const parts = [];
      if (any.length) parts.push(any.length > 1 ? `(${any.join(" OR ")})` : any[0]);
      parts.push(...all);
      let t = parts.join(" AND ") || "（キーワードなし）";
      const st = c.study_type;
      const suffix = { only: "のみ", prefer: "を優先", exclude: "を除外" };
      if (st && STUDY_LABELS[st.type]) t += `［${STUDY_LABELS[st.type]}${suffix[st.mode] || ""}］`;
      return t;
    }
    function chips(list, kind) {
      return list.map((k, i) => `<span class="chip">${esc(k)}<button aria-label="${esc(k)} を削除" data-del="${kind}:${i}">×</button></span>`).join("")
        || '<p class="note">（なし）</p>';
    }
    function renderConfig() {
      const box = document.getElementById("cfg");
      config.keywords = config.keywords || [];
      config.required_keywords = config.required_keywords || [];
      const st = config.study_type || {};
      box.innerHTML = `
        <label>テーマ（レポートの見出しに使います）<input type="text" id="c-theme" value="${esc(config.theme)}"></label>
        <p class="note">変更は次に作られるレポートから反映されます。すぐ確かめたいときは「レポートを取り直す」を押してください。検索にはテーマではなくキーワードが使われます。</p>
        <h3>いずれかを含む（OR）</h3>
        <p class="note">このうち1つでも含む論文を探します。</p>
        <div>${chips(config.keywords, "any")}</div>
        <label>追加（英語推奨）<input type="text" id="c-new-any" autocapitalize="off" placeholder="例: black carbon"></label>
        <button class="btn secondary" data-add="any">「いずれか」に追加</button>
        <h3>必ず含む（AND）</h3>
        <p class="note">ここに入れた語は、すべて含む論文だけに絞ります。</p>
        <div>${chips(config.required_keywords, "all")}</div>
        <label>追加（英語推奨）<input type="text" id="c-new-all" autocapitalize="off" placeholder="例: mice"></label>
        <button class="btn secondary" data-add="all">「必ず含む」に追加</button>
        <h3>研究の種類</h3>
        <label>種類<select id="c-stype">
          <option value="">指定しない</option>
          ${Object.entries(STUDY_LABELS).map(([k, v]) => `<option value="${k}" ${st.type === k ? "selected" : ""}>${v}</option>`).join("")}
        </select></label>
        <label>扱い<select id="c-smode">
          ${Object.entries(MODE_LABELS).map(([k, v]) => `<option value="${k}" ${(st.mode || "only") === k ? "selected" : ""}>${v}</option>`).join("")}
        </select></label>
        <p class="note">「これだけ集める」は検索条件に加えて絞り込み、「優先する」は当てはまる論文の点数を上げ、「除外する」は当てはまる論文を外します。種類の判定は MeSH とアブストラクトの語による推定なので、取りこぼしや誤判定があります。</p>
        <div class="card"><p class="note">検索条件</p><p id="c-query">${esc(queryText(config))}</p></div>
        <h3>検索期間</h3>
        <label>期間の決め方<select id="c-pmode">
          <option value="recent" ${config.date_from ? "" : "selected"}>直近の日数で指定</option>
          <option value="range" ${config.date_from ? "selected" : ""}>日付で指定</option>
        </select></label>
        <div id="c-recent" ${config.date_from ? "hidden" : ""}>
          <label>直近何日分<input type="number" id="c-days" min="7" max="1825" value="${Number(config.lookback_days) || 35}"></label>
        </div>
        <div id="c-range" ${config.date_from ? "" : "hidden"}>
          <label>開始日<input type="date" id="c-from" value="${esc(config.date_from || "")}"></label>
          <label>終了日<input type="date" id="c-to" value="${esc(config.date_to || "")}"></label>
          <p class="note">日付での指定は「レポートを取り直す」のときだけ使われ、月ごとのレポートとは別のレポートとして作られます。既に紹介した論文も含めて選びます。毎月1日の自動作成は、いつも「直近の日数」で作られます。</p>
        </div>
        <p class="note">期間を長くすると、ヒット件数が多くなり、各データベースから関連度の高い500件までしか取り込めません。</p>
        <label>要約する本数<input type="number" id="c-topn" min="1" max="20" value="${Number(config.top_n) || 10}"></label>
        <button class="btn" id="c-save">変更を保存</button>`;
      // 再描画の前に、入力中のテーマ・本数・研究の種類を取り込んでおく（消えないように）
      const syncFields = () => {
        config.theme = document.getElementById("c-theme").value;
        config.top_n = Math.min(20, Math.max(1, Number(document.getElementById("c-topn").value) || 10));
        config.lookback_days = Math.min(1825, Math.max(7, Number(document.getElementById("c-days").value) || 35));
        if (document.getElementById("c-pmode").value === "range") {
          config.date_from = document.getElementById("c-from").value || null;
          config.date_to = document.getElementById("c-to").value || null;
        } else {
          config.date_from = null;
          config.date_to = null;
        }
        const t = document.getElementById("c-stype").value;
        config.study_type = t ? { type: t, mode: document.getElementById("c-smode").value } : null;
      };
      const listOf = (kind) => (kind === "all" ? config.required_keywords : config.keywords);
      box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
        syncFields();
        const [kind, i] = b.dataset.del.split(":");
        listOf(kind).splice(Number(i), 1);
        renderConfig();
      }));
      box.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => {
        syncFields();
        const kind = b.dataset.add;
        const k = document.getElementById(`c-new-${kind}`).value.trim();
        if (/["()\[\]\\]/.test(k)) { msg("引用符・括弧・バックスラッシュは使えません", true); return; }
        if (k && !config.keywords.includes(k) && !config.required_keywords.includes(k)) listOf(kind).push(k);
        renderConfig();
      }));
      document.getElementById("c-pmode").addEventListener("change", (e) => {
        document.getElementById("c-recent").hidden = e.target.value === "range";
        document.getElementById("c-range").hidden = e.target.value !== "range";
      });
      ["c-stype", "c-smode"].forEach((id) => document.getElementById(id).addEventListener("change", () => {
        syncFields();
        document.getElementById("c-query").textContent = queryText(config);
      }));
      document.getElementById("c-save").addEventListener("click", async (ev) => {
        syncFields();
        if (!config.keywords.length && !config.required_keywords.length) { msg("キーワードを1つ以上設定してください", true); return; }
        if (document.getElementById("c-pmode").value === "range") {
          if (!config.date_from || !config.date_to) { msg("開始日と終了日を入力してください", true); return; }
          if (config.date_from > config.date_to) { msg("開始日が終了日より後になっています", true); return; }
        }
        const cred = await credentials();
        if (!cred) return;
        ev.target.disabled = true;
        ev.target.textContent = "保存中…";
        try {
          const res = await callWorker("config", {
            ...cred,
            config: {
              theme: config.theme, keywords: config.keywords, required_keywords: config.required_keywords,
              study_type: config.study_type, top_n: config.top_n,
              lookback_days: config.lookback_days, date_from: config.date_from, date_to: config.date_to,
            },
          });
          config = res.config;
          try { localStorage.setItem("cache:config.json", JSON.stringify(config)); } catch { /* 無視 */ }
          renderConfig();
          if (!("required_keywords" in config) || !("date_from" in config)) {
            msg("保存されましたが、変更用サーバーが古いため 新しい項目（AND 条件・研究の種類・期間）が保存されていない可能性があります。Worker を更新してください", true);
          } else {
            msg("保存されました。次回のレポートから反映されます");
          }
        } catch (e) { msg(e.message, true); } finally {
          const b = document.getElementById("c-save");
          if (b) { b.disabled = false; b.textContent = "変更を保存"; }
        }
      });
    }
    loadConfig();
  }

  // ---------------------------------------------------------------- 画面: お気に入り
  function viewFavorites() {
    setHeader("お気に入り", true);
    const favs = Object.values(loadFavs()).sort((a, b) => String(b.added_at).localeCompare(String(a.added_at)));
    if (!favs.length) {
      $app.innerHTML = '<p class="empty">お気に入りはまだありません。<br>論文の ☆ を押すと、ここに集まります。</p>';
      return;
    }
    $app.innerHTML = `
      <p class="note">お気に入りはこの端末のブラウザに保存しています。別の端末とは共有されません。</p>
      ${favs.map((f) => {
        // 要約のある論文はアプリ内の詳細へ、一覧から追加した論文は論文のページへ
        const inApp = f.report_id && f.index !== null && f.index !== undefined;
        const href = inApp ? `#/r/${encodeURIComponent(f.report_id)}/p/${f.index}` : safeUrl(f.url);
        return `
        <a class="card has-fav" href="${href}" ${inApp ? "" : 'target="_blank" rel="noopener"'}>
          <button class="fav on" aria-pressed="true" aria-label="お気に入り" data-fav="${esc(JSON.stringify(f))}">★</button>
          <h2>${esc(f.title_ja || f.title)}</h2>
          ${f.title_ja ? `<p class="meta"><i>${esc(f.title)}</i></p>` : ""}
          <div class="meta">${esc([f.journal, f.published].filter(Boolean).join(" ・ "))}</div>
          ${f.summary ? `<p class="clamp">${esc(f.summary)}</p>` : ""}
        </a>`;
      }).join("")}`;
  }

  // ---------------------------------------------------------------- ルーティング
  function route() {
    let parts;
    try { parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent); } catch { parts = []; }
    window.scrollTo(0, 0);
    if (parts[0] === "settings") return viewSettings();
    if (parts[0] === "favorites") return viewFavorites();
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
  document.getElementById("fav-btn").addEventListener("click", () => { location.hash = "#/favorites"; });
  document.getElementById("settings-btn").addEventListener("click", () => { location.hash = "#/settings"; });
  window.addEventListener("hashchange", route);
  route();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => { /* 未対応環境は無視 */ });
  }
})();
