import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { homedir } from "node:os";
import { join } from "node:path";
const evidence = JSON.parse(await readFile(".hosted-results.json", "utf8"));
if (evidence.transport !== "deployed-worker")
  throw new Error("Local results cannot establish hosted CPU usage");
const file =
  process.env.CLOUDFLARE_ANALYTICS_TOKEN_FILE ??
  join(homedir(), ".config/caffeinawa/cloudflare-feasibility.env");
const token = parseEnv(await readFile(file, "utf8")).CLOUDFLARE_API_TOKEN;
if (!token) throw new Error("Missing analytics token");
async function query(query) {
  const r = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json();
  if (!r.ok || j.errors?.length)
    throw new Error(
      "Cloudflare analytics unavailable; verify Account Analytics Read",
    );
  return j.data;
}
const schema = await query(
  '{ __type(name:"AccountWorkersInvocationsAdaptiveQuantiles") { fields { name description } } }',
);
for (const name of ["cpuTimeP50", "cpuTimeP99"])
  if (
    !schema.__type?.fields?.some(
      (f) => f.name === name && f.description.includes("microseconds"),
    )
  )
    throw new Error("CPU units must be verified before conversion");
const start = new Date(evidence.startedAt);
if (!Number.isFinite(start.valueOf()))
  throw new Error("Missing measurement start");
const end = new Date(evidence.finishedAt);
if (!Number.isFinite(end.valueOf())) throw new Error("Missing measurement end");
end.setTime(end.valueOf() + 1000);
const data = await query(
  `query { viewer { accounts(filter:{accountTag:"690b3627c20e1e793c9baf8fb7963d9e"}) { workersInvocationsAdaptive(limit:100,filter:{scriptName:"caffeinawa-feasibility",datetime_geq:"${start.toISOString()}",datetime_leq:"${end.toISOString()}"}) { dimensions {status} sum {requests errors} quantiles {cpuTimeP50 cpuTimeP99} } } } }`,
);
const rows = data.viewer?.accounts?.[0]?.workersInvocationsAdaptive ?? [];
if (!rows.length)
  throw new Error("Metrics not ingested yet; no CPU pass can be claimed");
const measured = rows.map((r) => ({
  status: r.dimensions.status,
  requests: r.sum.requests,
  errors: r.sum.errors,
  cpuP50Ms: r.quantiles.cpuTimeP50 / 1000,
  cpuP99Ms: r.quantiles.cpuTimeP99 / 1000,
}));
const requests = measured.reduce((n, r) => n + r.requests, 0);
const cpuGate = measured.some(
  (r) => r.errors > 0 || r.status !== "success" || r.cpuP99Ms > 10,
)
  ? "fail"
  : "pass";
const result = {
  worker: "caffeinawa-feasibility",
  measuredAt: new Date().toISOString(),
  requests,
  rows: measured,
  freeCpuLimitMs: 10,
  cpuGate,
  sampleWarning:
    "Small mixed-workload sample, not a production capacity guarantee",
};
await writeFile(
  ".hosted-metrics.json",
  JSON.stringify(result, null, 2) + "\n",
  { mode: 0o600 },
);
console.log(JSON.stringify(result));
if (cpuGate === "fail") process.exitCode = 1;
