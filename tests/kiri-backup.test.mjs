import test from "node:test";
import assert from "node:assert/strict";
import { recover } from "../ops/kiri-backup.mjs";

const when = Date.parse("2026-12-10T07:42:00Z");
const event = { scheduledTime: when };
const calendar = { start: "2026-01-01", end: "2027-12-31", sessions: ["2026-12-08", "2026-12-09", "2026-12-10"] };
function fixture({ saved = "2026-12-08", running = false, cal = calendar, code = 204 } = {}) {
  const calls = [];
  const request = async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes("market_sessions.json")) return Response.json(cal);
    if (url.includes("scan_status.json")) return Response.json({ ok: true, market_date: saved });
    if (url.includes("/runs?")) return Response.json({ workflow_runs: running ? [{ status: "in_progress" }] : [] });
    if (url.endsWith("/dispatches")) return new Response(null, { status: code });
    throw new Error("unexpected URL");
  };
  const run = (env = { GITHUB_ACTIONS_TOKEN: "fixture" }, now = when) => recover(event, env, request, now);
  return { run, calls };
}
test("skips if current, and never sends auth to public data", async () => {
  const f = fixture({ saved: "2026-12-09" });
  assert.equal(await f.run({}), "already-saved");
  assert.equal(f.calls.length, 2);
  assert.ok(f.calls.every(([, req]) => !req.headers?.Authorization));
});
test("uses the calendar over the adjacent holiday", async () => {
  const f = fixture({ cal: { ...calendar, sessions: ["2026-12-08", "2026-12-10"] } });
  assert.equal(await f.run(), "already-saved");
});
test("stale database dispatches in if-stale mode, once", async () => {
  const f = fixture();
  assert.equal(await f.run(), "dispatched");
  assert.equal(f.calls.filter(([,req]) => req.method === "POST").length, 1);
  const [url, req] = f.calls.at(-1);
  assert.match(url, /nyokki0204-boop\/ibd-screener\/actions\/workflows\/scan\.yml\/dispatches$/);
  assert.deepEqual(JSON.parse(req.body), { ref: "main", inputs: { mode: "if-stale" } });
});
test("skips if an existing run can finish", async () => {
  const f = fixture({ running: true });
  assert.equal(await f.run(), "already-running");
  assert.equal(f.calls.length, 3);
});
test("ignores a cron delivered outside its window", async () => {
  const f = fixture();
  assert.equal(await f.run({}, when + 61 * 60000), "outside-window");
  assert.equal(f.calls.length, 0);
});
test("fails closed on expired calendar, missing token, or denied dispatch", async () => {
  await assert.rejects(fixture({ cal: { ...calendar, end: "2026-12-09" } }).run(), /calendar/);
  await assert.rejects(fixture().run({}), /credential/);
  await assert.rejects(fixture({ code: 403 }).run(), /HTTP 403/);
});
