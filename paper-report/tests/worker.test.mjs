// node --test paper-report/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { validateConfig } from "../worker/worker.js";

test("validateConfig: AND/OR と研究の種類", () => {
  assert.deepEqual(
    validateConfig({ keywords: ["6PPDQ"], required_keywords: ["mice"], study_type: { type: "animal", mode: "only" } }),
    { keywords: ["6PPDQ"], required_keywords: ["mice"], study_type: { type: "animal", mode: "only" } });
  assert.equal(typeof validateConfig({ keywords: [], required_keywords: [] }), "string");
  assert.equal(typeof validateConfig({ keywords: ["a(b"] }), "string");
  assert.deepEqual(validateConfig({ study_type: { type: "any" } }), { study_type: null });
});

test("validateConfig: 期間", () => {
  assert.deepEqual(validateConfig({ date_from: "2024-01-01", date_to: "2024-06-30", lookback_days: 60 }),
    { lookback_days: 60, date_from: "2024-01-01", date_to: "2024-06-30" });
  assert.equal(typeof validateConfig({ date_from: "2024-07-01", date_to: "2024-06-30" }), "string");
  assert.equal(typeof validateConfig({ date_from: "2024-07-01", date_to: null }), "string");
  assert.equal(typeof validateConfig({ lookback_days: 3 }), "string");
  assert.deepEqual(validateConfig({ date_from: null, date_to: null }), { date_from: null, date_to: null });
});

test("GET /read: 決まったファイルだけ、許可された Origin からだけ", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => (String(u).endsWith("/repos/Sys-Tile/TIL")
    ? new Response('{"default_branch":"main"}') : new Response('{"ok":1}'));
  const env = { ALLOWED_ORIGIN: "https://sys-tile.github.io", REPO: "Sys-Tile/TIL", GITHUB_TOKEN: "t" };
  const get = (file, origin = "https://sys-tile.github.io") => worker.fetch(
    new Request(`https://w/read?file=${encodeURIComponent(file)}`, { headers: { Origin: origin } }), env);
  try {
    assert.equal((await get("config.json")).status, 200);
    assert.equal((await get("reports/index.json")).status, 200);
    assert.equal((await get("reports/range_2024-01-01_2024-06-30.json")).status, 200);
    assert.equal((await get("../secret")).status, 400);
    assert.equal((await get("reports/../x.json")).status, 400);
    assert.equal((await get("config.json", "https://evil.example")).status, 403);
  } finally {
    globalThis.fetch = realFetch;
  }
});
