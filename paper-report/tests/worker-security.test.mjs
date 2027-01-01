// Worker の認証・入力・エラー処理のセキュリティテスト
// node --test paper-report/tests/worker-security.test.mjs
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import worker, { clientNetwork, validateConfig } from "../worker/worker.js";

const ORIGIN = "https://sys-tile.github.io";
const PASSWORD = "correct horse battery";

async function hashPassword(password) {
  const b64 = (b) => Buffer.from(b).toString("base64");
  const salt = new Uint8Array(16).fill(7);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 1000 }, key, 256);
  return ["pbkdf2", "1000", b64(salt), b64(bits)].join("$");
}

let seq = 0;
/** テストごとに別の名前と IP を使い、Worker 内のメモリの回数が混ざらないようにします */
async function setup({ github = () => new Response("{}"), kv = {} } = {}) {
  const id = ++seq;
  const name = `user${id}`;
  const store = new Map();
  const env = {
    ALLOWED_ORIGIN: ORIGIN, REPO: "Sys-Tile/TIL", BRANCH: "main", GITHUB_TOKEN: "secret-token",
    USERS: JSON.stringify({ [name]: await hashPassword(PASSWORD) }),
    ATTEMPTS: {
      get: async (k) => store.get(k) ?? null,
      put: async (k, v) => { store.set(k, v); },
      ...kv,
    },
  };
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return github(String(url), init);
  };
  const post = (action, body, { ip = `192.0.2.${id}`, raw } = {}) => worker.fetch(new Request(`https://w/${action}`, {
    method: "POST", headers: { Origin: ORIGIN, "CF-Connecting-IP": ip }, body: raw ?? JSON.stringify(body),
  }), env);
  return { name, env, calls, post };
}

const realFetch = globalThis.fetch;
const realError = console.error;
beforeEach(() => { console.error = () => {}; });
afterEach(() => { globalThis.fetch = realFetch; console.error = realError; });

test("認証: 正しいパスワードだけ通し、応答はキャッシュさせない", async () => {
  const { name, post } = await setup();
  const ok = await post("login", { name: name.toUpperCase(), password: PASSWORD });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("Cache-Control"), "no-store");
  assert.equal(ok.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal((await post("login", { name, password: "wrong" })).status, 401);
  assert.equal((await post("login", { name: "nobody", password: PASSWORD })).status, 401);
});

test("認証: 同時に大量に送っても上限をすり抜けない", async () => {
  // KV の反映が遅れて、いつも 0 回に見える最悪の場合
  const { name, post } = await setup({ kv: { get: async () => null } });
  const statuses = await Promise.all(Array.from({ length: 100 },
    async () => (await post("login", { name, password: "wrong" })).status));
  assert.equal(statuses.filter((s) => s === 401).length, 20);
  assert.equal(statuses.filter((s) => s === 429).length, 80);
});

test("認証: 上限に達すると正しいパスワードでも断る。別の回線の本人は締め出されない", async () => {
  const { name, post } = await setup();
  for (let i = 0; i < 20; i++) await post("login", { name, password: "wrong" });
  assert.equal((await post("login", { name, password: PASSWORD })).status, 429);
  assert.equal((await post("login", { name, password: PASSWORD }, { ip: "203.0.113.200" })).status, 200);
});

test("認証: 途中で自分のログインを挟んでも、回線ごとの回数は消えない", async () => {
  const { name, post } = await setup();
  let checked = 0;
  for (let i = 0; i < 80; i++) {
    if (i % 4 === 3) await post("login", { name, password: PASSWORD });
    else if ((await post("login", { name: `victim${i}`, password: "guess" })).status === 401) checked++;
  }
  assert.ok(checked <= 40, `${checked} 回照合された`);
});

test("認証: 回数を記録できないときは、照合せずに断る", async () => {
  const { name, post } = await setup({ kv: { put: async () => { throw new Error("KV limit"); } } });
  assert.equal((await post("login", { name, password: PASSWORD })).status, 503);
  assert.equal((await post("login", { name, password: "wrong" })).status, 503);
});

test("clientNetwork: IPv6 は /64 でまとめる", () => {
  assert.equal(clientNetwork("2001:db8:1:2:aaaa::1"), clientNetwork("2001:0db8:1:2:bbbb:cccc:dddd:eeee"));
  assert.notEqual(clientNetwork("2001:db8:1:2::1"), clientNetwork("2001:db8:1:3::1"));
  assert.equal(clientNetwork("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(clientNetwork("192.0.2.1"), "192.0.2.1");
});

test("不正な形のリクエストは 400 / 413 で断る", async () => {
  const { name, post } = await setup();
  for (const raw of ["null", "[]", "1", "{", ""]) {
    assert.equal((await post("login", null, { raw })).status, 400, raw);
  }
  assert.equal((await post("login", { name: { a: 1 }, password: ["x"] })).status, 400);
  assert.equal((await post("login", { name, password: "x".repeat(300) })).status, 400);
  assert.equal((await post("login", { name, password: "x".repeat(20000) })).status, 413);
});

test("GitHub のエラー本文を利用者に見せない", async () => {
  const { name, post } = await setup({ github: () => new Response("internal detail secret-token", { status: 500 }) });
  const res = await post("config", { name, password: PASSWORD, config: { theme: "x" } });
  assert.equal(res.status, 502);
  assert.doesNotMatch(await res.text(), /internal detail|secret-token/);
});

test("config: 許可した項目だけを書き換える", async () => {
  const current = { theme: "a", keywords: ["x"], model: "claude-haiku-5-5" };
  const { name, post, calls } = await setup({
    github: (url, init) => (init.method === "PUT" ? new Response("{}")
      : Response.json({ sha: "s", content: Buffer.from(JSON.stringify(current)).toString("base64") })),
  });
  const res = await post("config", { name, password: PASSWORD, config: { theme: "b", model: "expensive", weights: {} } });
  assert.equal(res.status, 200);
  const put = JSON.parse(calls.find((c) => c.init.method === "PUT").init.body);
  assert.deepEqual(JSON.parse(Buffer.from(put.content, "base64").toString()), { ...current, theme: "b" });
});

test("run: 続けて実行できない。失敗したときはすぐやり直せる", async () => {
  let status = 500;
  const { name, post } = await setup({ github: () => new Response(status === 204 ? null : "{}", { status }) });
  const run = async () => (await post("run", { name, password: PASSWORD })).status;
  assert.equal(await run(), 502);
  status = 204;
  assert.equal(await run(), 200);
  assert.equal(await run(), 429);
});

test("GET /read: 2回目からは ETag で確かめ、変わっていれば新しい内容を返す", async () => {
  let version = 1;
  const { env, calls } = await setup({
    github: (_url, init) => (init.headers["If-None-Match"] === `"v${version}"`
      ? new Response(null, { status: 304 })
      : new Response(`{"v":${version}}`, { headers: { ETag: `"v${version}"` } })),
  });
  const read = async (file = "reports/2031-01.json") => worker.fetch(
    new Request(`https://w/read?file=${encodeURIComponent(file)}`, { headers: { Origin: ORIGIN } }), env);
  assert.equal(await (await read()).text(), '{"v":1}');
  assert.equal(await (await read()).text(), '{"v":1}');
  assert.equal(calls[1].init.headers["If-None-Match"], '"v1"');
  version = 2;
  assert.equal(await (await read()).text(), '{"v":2}');
  assert.equal((await read("reports/seen.json")).status, 400);
});

test("validateConfig: 制御文字と実在しない日付を断る", () => {
  assert.equal(typeof validateConfig({ theme: "a\n# 偽の見出し" }), "string");
  assert.equal(typeof validateConfig({ keywords: ["x\n::error::y"] }), "string");
  assert.equal(typeof validateConfig({ keywords: ["x\\"] }), "string");
  assert.equal(typeof validateConfig({ date_from: "2024-02-31", date_to: "2024-06-30" }), "string");
  assert.equal(typeof validateConfig([]), "string");
});
