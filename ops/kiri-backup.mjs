// Deploy only as a scheduled Worker (no public route or fetch handler).
const ROOT = "https://raw.githubusercontent.com/nyokki0204-boop/ibd-screener/main/data";
const WORKFLOW = "https://api.github.com/repos/nyokki0204-boop/ibd-screener/actions/workflows/scan.yml";

async function json(response, what) {
  if (!response.ok) throw new Error(what + ": HTTP " + response.status);
  return response.json();
}

export async function recover({ scheduledTime }, env, request = fetch, now = Date.now()) {
  const due = new Date(scheduledTime);
  // 07:42 UTC is before the opening bell and after the prior session
  // even across US DST. Ignore deliveries delayed beyond the morning UTC.
  if (due.getUTCHours() !== 7 || due.getUTCMinutes() !== 42 ||
      ![2, 3, 4, 5, 6].includes(due.getUTCDay()) ||
      now < scheduledTime || now - scheduledTime > 60 * 60 * 1000) return "outside-window";
  const day = due.toISOString().slice(0, 10);
  const cache = "?check=" + scheduledTime;
  const opts = { redirect: "error", signal: AbortSignal.timeout(10000) };
  const [cal, status] = await Promise.all([
    request(ROOT + "/market_sessions.json" + cache, opts).then(r => json(r, "calendar")),
    request(ROOT + "/scan_status.json" + cache, opts).then(r => json(r, "scan status")),
  ]);
  if (!Array.isArray(cal.sessions) || !cal.start || !cal.end || day <= cal.start || day > cal.end)
    throw new Error("Exchange calendar does not cover the scheduled date");
  const date = cal.sessions.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < day).sort().at(-1);
  if (!date || typeof status?.market_date !== "string") throw new Error("Missing session metadata");
  if (status.ok === true && status.market_date >= date) return "already-saved";
  if (!env.GITHUB_ACTIONS_TOKEN) throw new Error("No GitHub Actions credential configured");
  const headers = {
    Authorization: "Bearer " + env.GITHUB_ACTIONS_TOKEN,
    Accept: "application/vnd.github+json",
    "User-Agent": "kiri-scan-backup",
  };
  const runs = await json(await request(WORKFLOW + "/runs?per_page=5", { ...opts, headers }), "workflow runs");
  if (!Array.isArray(runs.workflow_runs)) throw new Error("Could not verify workflow activity");
  if (runs.workflow_runs.some(r => r.status !== "completed")) return "already-running";
  const response = await request(WORKFLOW + "/dispatches", {
    ...opts, method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main", inputs: { mode: "if-stale" } }),
  });
  if (!response.ok) throw new Error("Dispatch: HTTP " + response.status);
  return "dispatched";
}

export default {
  async scheduled(event, env) {
    console.log(await recover(event, env));
  },
};
