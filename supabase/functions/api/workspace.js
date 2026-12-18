import { SimulationEngine } from "./engine/SimulationEngine.js";
import { LockManager } from "./engine/lockManager.js";
import { dispatch } from "./routes.js";
import { seed } from "./seed.js";

// Called inside a single PostgreSQL transaction. SQL text is application-owned;
// request fields only enter through bound parameters.
export async function execute(
  query,
  uid,
  method,
  path,
  params = {},
  body = {},
) {
  await query("SET LOCAL ROLE authenticated");
  await query("SET LOCAL search_path = osdb, pg_catalog");
  await query(
    "SELECT set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
    [uid, JSON.stringify({ sub: uid, role: "authenticated" })],
  );
  await query(
    "INSERT INTO simulation_sessions DEFAULT VALUES ON CONFLICT (owner_id) DO NOTHING",
  );
  const [session] = await query(
    "SELECT id,snapshot FROM simulation_sessions WHERE owner_id=auth.uid() FOR UPDATE",
  );
  if (!session) throw new Error("Workspace unavailable");
  const db = {
    async query(sql, values = []) {
      let n = 0;
      const insert = /^\s*INSERT INTO/i.test(sql);
      const text = sql.replace(/\?/g, () => "$" + (++n)) +
        (insert ? " RETURNING id" : "");
      const rows = await query(
        text,
        values.map((v) => v instanceof Date ? v.toISOString() : v ?? null),
      );
      return [insert ? { insertId: rows[0].id } : rows];
    },
  };
  const engine = new SimulationEngine(db);
  if (session.snapshot) {
    Object.assign(engine, session.snapshot);
    engine.lockManager = Object.assign(
      new LockManager(),
      session.snapshot.lockManager,
    );
  } else {
    await query(seed);
  }
  engine.sessionId = session.id;
  await engine.syncRecordsFromDb();
  if (!session.snapshot) await engine.persistMemoryBlocks();
  let changed = !session.snapshot || method !== "GET";
  // Serialize simultaneous tabs on the session row and never replay missed time.
  if (
    path === "/simulation/status" && engine.status === "RUNNING" &&
    Date.now() >= engine.nextTickAt
  ) {
    await engine.step();
    if (engine.status === "RUNNING") engine.startTimer();
    changed = true;
  }
  if (path === "/simulation/step" && engine.status === "RUNNING") {
    throw new Error("Pause before stepping");
  }
  if (
    body.processId != null &&
    !engine.processes.some((p) => p.id === Number(body.processId))
  ) throw new Error("Unknown process");
  if (
    body.balanceValue != null &&
    (!Number.isFinite(+body.balanceValue) || +body.balanceValue < 0)
  ) throw new Error("Invalid balance");
  if (body.deltaValue != null && !Number.isFinite(+body.deltaValue)) {
    throw new Error("Invalid amount");
  }
  if (
    body.blocks != null &&
    (!Array.isArray(body.blocks) || body.blocks.length > 128 ||
      body.blocks.some((b) => !Number.isInteger(+b.size) || +b.size < 1))
  ) throw new Error("Invalid memory blocks");
  if (
    body.requestedSize != null &&
    (!Number.isInteger(+body.requestedSize) || +body.requestedSize <= 0)
  ) throw new Error("Invalid allocation size");
  if (path.startsWith("/cpu/") && body.processes) {
    if (
      !Array.isArray(body.processes) || body.processes.length > 100 ||
      body.processes.some((p) =>
        !Number.isInteger(+p.burstTime) || +p.burstTime < 1 ||
        +p.burstTime > 200 ||
        !Number.isInteger(+p.arrivalTime) || +p.arrivalTime < 0 ||
        +p.arrivalTime > 10000
      )
    ) throw new Error("Invalid CPU workload");
  }
  if (
    body.timeQuantum != null &&
    (!Number.isInteger(+body.timeQuantum) || +body.timeQuantum < 1)
  ) throw new Error("Invalid time quantum");
  if (
    path === "/processes" && method === "POST" && engine.processes.length >= 100
  ) throw new Error("Reset before adding more processes");
  const result = await dispatch(engine, method, path, params, body);
  if (changed) {
    const { db: connection, records, ...snapshot } = engine;
    await query(
      "UPDATE simulation_sessions SET snapshot=$1::jsonb WHERE id=$2",
      [JSON.stringify(snapshot), session.id],
    );
  }
  return result;
}
