// 登録用の文字列（PBKDF2 ハッシュ）を、このブラウザの中だけで計算します
(() => {
  const users = {};
  const $ = (id) => document.getElementById(id);
  const toB64 = (bytes) => btoa(String.fromCharCode(...bytes));
  async function hash(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256));
    return `pbkdf2$100000$${toB64(salt)}$${toB64(bits)}`;
  }
  $("add").addEventListener("click", async () => {
    const name = $("name").value.trim();
    const pw = $("pw").value;
    if (!name) { $("msg").textContent = "名前を入力してください"; return; }
    if (pw.length < 12) { $("msg").textContent = "パスワードは12文字以上にしてください"; return; }
    if (pw !== $("pw2").value) { $("msg").textContent = "確認用のパスワードが一致しません"; return; }
    users[name] = await hash(pw);
    $("out").value = JSON.stringify(users, null, 1);
    $("pw").value = $("pw2").value = $("name").value = "";
    $("msg").textContent = `${name} さんを追加しました（${Object.keys(users).length} 人）`;
  });
  $("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("out").value); $("msg").textContent = "コピーしました"; }
    catch { $("out").select(); $("msg").textContent = "選択しました。手動でコピーしてください"; }
  });
})();
