// All queued writes belong to one request and run inside the caller's transaction.
// Only static SQL templates from the engine are accepted. Values stay bound.
const sizes = new Map([
  ["normal-execution", 4],
  ["cpu-comparison", 5],
  ["deadlock", 2],
  ["memory-contention", 3],
  ["lock-conflict", 2],
  ["shared-reads", 2],
]);
const audit = new Set(["process_execution_logs", "transaction_logs"]);
const staged = new Set([
  "processes",
  "transactions",
  "locks",
  "resource_allocations",
  "deadlock_logs",
]);
const param = (v) => v instanceof Date ? v.toISOString() : v ?? null;

export function createWriter(run, path, body) {
  const scenario = path === "/deadlocks/simulate"
    ? "deadlock"
    : path === "/concurrency/run-scenario"
    ? (["shared-reads", "read-write"].includes(body.mode || "read-write") ? "shared-reads" : "lock-conflict")
    : path.startsWith("/simulation/scenario/")
    ? path.split("/").pop()
    : "";
  const count = sizes.get(scenario);
  const pending = new Map();
  const ids = {};
  let resetting = false;

  function queue(table, sql, values) {
    const match = sql.match(
      /^INSERT INTO (\w+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)\s*$/i,
    );
    if (!match) throw Error("Unexpected insert template for " + table);
    const id = ids[table]?.shift();
    if (ids[table] && id == null) {
      throw Error("Scenario ID reservation exhausted");
    }
    const columns = match[2].split(",").map((s) => s.trim());
    let v = 0;
    const row = match[3].split(",").map((s) => {
      const token = s.trim();
      if (token === "?") return param(values[v++]);
      if (/^'\w+'$/.test(token)) return token.slice(1, -1);
      if (/^\d+$/.test(token)) return Number(token);
      throw Error("Unexpected insert value");
    });
    if (id != null) {
      columns.unshift("id");
      row.unshift(id);
    }
    if (!pending.has(table)) pending.set(table, { columns, rows: [] });
    pending.get(table).rows.push(row);
    return [{ insertId: id }];
  }

  async function flushInserts(engine) {
    if (!pending.size) return;
    const args = [], ctes = [];
    // A scenario builds new rows before they exist in SQL. Persist final
    // statuses once, while keeping each intermediate audit event.
    for (const [table, { columns, rows }] of pending) {
      if (table === "processes" || table === "transactions") {
        const procs = table === "processes";
        const extra = procs
          ? ["waiting_reason"]
          : ["start_time", "completion_time", "execution_ms", "error_message"];
        columns.push(...extra);
        for (const row of rows) {
          const item = engine[table].find((x) => x.id === row[0]);
          row[columns.indexOf("status")] = item.status;
          if (procs) row.push(item.waitingReason);
          else {
            row[columns.indexOf("lifecycle_stage")] = item.lifecycleStage;
            row.push(
              item.startTime,
              item.completionTime,
              item.executionMs,
              item.errorMessage,
            );
          }
        }
      }
      const tuples = rows.map((row) =>
        "(" + row.map((v) => "$" + args.push(param(v))).join(",") + ")"
      );
      ctes.push(
        "write_" + table + " AS (INSERT INTO " + table + " (" +
          columns.join(",") + ") VALUES " + tuples.join(",") + ")",
      );
    }
    await run("WITH " + ctes.join(",") + " SELECT 1", args);
    pending.clear();
  }

  return {
    memoryDirty: false,
    started: false,
    ended: false,
    async reset(sessionId) {
      resetting = true;
      // FK cascades clear locks, resource allocations and both audit tables.
      // Use PostgreSQL sequences so parallel users never share IDs.
      const rows = await run(
        `
        WITH clear_deadlocks AS (DELETE FROM deadlock_logs WHERE session_id=$1),
             clear_transactions AS (DELETE FROM transactions WHERE session_id=$1),
             clear_processes AS (DELETE FROM processes WHERE session_id=$1)
        SELECT nextval('transactions_id_seq')::int AS tid,
          CASE WHEN $3 THEN nextval('processes_id_seq')::int END AS pid,
          CASE WHEN n=1 AND $4 THEN nextval('deadlock_logs_id_seq')::int END AS did
        FROM generate_series(1,$2::int) n`,
        [
          sessionId,
          count || 0,
          scenario !== "shared-reads",
          scenario === "deadlock",
        ],
      );
      if (count) {
        ids.transactions = rows.map((r) => r.tid);
        if (scenario !== "shared-reads") ids.processes = rows.map((r) => r.pid);
        if (scenario === "deadlock") {
          ids.deadlock_logs = rows.map((r) => r.did).filter(Boolean);
        }
      }
    },
    async query(sql, values = []) {
      const table = sql.match(/^INSERT INTO (\w+)/i)?.[1];
      if (audit.has(table) || (resetting && count && staged.has(table))) {
        return queue(table, sql, values);
      }
      if (
        resetting && count && /^UPDATE (transactions|processes)\s/i.test(sql)
      ) return [[]];
      let n = 0;
      const text = sql.replace(/\?/g, () => "$" + (++n)) +
        (table ? " RETURNING id" : "");
      const rows = await run(text, values.map(param));
      return [table ? { insertId: rows[0].id } : rows];
    },
    async flush(engine) {
      await flushInserts(engine);
      if (this.memoryDirty) {
        const blocks = engine.memoryBlocks.map(
          (b) => [
            b.blockIndex,
            b.startAddress,
            b.size,
            b.requestedSize || 0,
            b.status,
            b.processId || null,
          ],
        );
        const saved = await run(
          `
          WITH cleared AS (DELETE FROM memory_blocks WHERE session_id=$1)
          INSERT INTO memory_blocks(session_id,block_index,start_address,size,requested_size,status,process_id)
          SELECT $1,(b->>0)::int,(b->>1)::int,(b->>2)::int,(b->>3)::int,b->>4,(b->>5)::int
          FROM jsonb_array_elements($2::jsonb) b RETURNING id,block_index`,
          [engine.sessionId, JSON.stringify(blocks)],
        );
        for (const row of saved) {
          engine.memoryBlocks[row.block_index].id = row.id;
        }
      }
      const { db, records, ...snapshot } = engine;
      await run(
        `UPDATE simulation_sessions SET snapshot=$1::jsonb,status=$2,cpu_algorithm=$3,
        time_quantum=$4,memory_strategy=$5,total_memory=$6,tick_interval_ms=$7,tick_count=$8,
        started_at=CASE WHEN $9 THEN NULL WHEN $10 THEN COALESCE(started_at,now()) ELSE started_at END,
        ended_at=CASE WHEN $9 THEN NULL WHEN $11 THEN now() ELSE ended_at END WHERE id=$12`,
        [
          JSON.stringify(snapshot),
          engine.status,
          engine.cpuAlgorithm,
          engine.timeQuantum,
          engine.memoryStrategy,
          engine.totalMemory,
          engine.tickIntervalMs,
          engine.tickCount,
          resetting,
          this.started,
          this.ended,
          engine.sessionId,
        ],
      );
    },
  };
}
