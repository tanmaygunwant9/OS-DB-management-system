import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { execute } from "../supabase/functions/api/workspace.js";
const db = new PGlite();
const one = crypto.randomUUID(), two = crypto.randomUUID();
await db.exec(
  "CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key); CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE SQL STABLE AS $$ SELECT current_setting('request.jwt.claim.sub',true)::uuid $$; GRANT USAGE ON SCHEMA auth TO authenticated; INSERT INTO auth.users VALUES ('" +
    one + "'),('" + two + "');",
);
try {
  await db.exec(
    readFileSync("supabase/migrations/20261219000000_osdb.sql", "utf8"),
  );
  const api = async (path, method = "GET", body = {}, user = one) =>
    db.transaction(async (tx) => {
      let calls = 0;
      const result = await execute(
        async (s, v = []) => (calls++, (await tx.query(s, v)).rows),
        user,
        method,
        path,
        {},
        body,
      );
      if (!result.data) throw Error(path);
      if (
        path.startsWith("/simulation/scenario/") ||
        path === "/deadlocks/simulate"
      ) {
        console.log(path, calls, "SQL calls");
        assert(calls <= 11);
        const id = result.data.state.session.id;
        const check = async (table) =>
          Number(
            (await tx.query(
              "select count(*) n from " + table + " where session_id=$1",
              [id],
            )).rows[0].n,
          );
        const st = result.data.state;
        assert.equal(await check("processes"), st.processes.length);
        assert.equal(await check("transactions"), st.transactions.length);
        assert.equal(await check("memory_blocks"), st.memory.blocks.length);
        assert.equal(await check("locks"), st.locks.length);
        assert.equal(await check("deadlock_logs"), st.deadlock.history.length);
        assert.equal(
          await check("process_execution_logs") >= st.processes.length,
          true,
        );
        assert.equal(
          await check("transaction_logs") >= st.transactions.length,
          true,
        );
        const rows =
          (await tx.query("select id,status from transactions order by id"))
            .rows;
        for (const t of st.transactions) {
          assert.equal(rows.find((x) => x.id === t.id).status, t.status);
        }
      }
      return result.data;
    });
  const post = (p, b) => api(p, "POST", b);
  const state = () => api("/simulation/status");
  assert.equal((await state()).records.length, 5);
  for (
    const name of [
      "normal-execution",
      "memory-contention",
      "lock-conflict",
      "deadlock",
      "cpu-comparison",
    ]
  ) {
    const { state: s } = await post("/simulation/scenario/" + name);
    console.log(name, s.processes.length, s.transactions.length);
    if (name === "normal-execution") {
      for (let i = 0; i < 12; i++) {
        if ((await state()).session.status === "COMPLETED") break;
        await post("/simulation/step");
      }
      const r = await state();
      assert.equal(r.metrics.completedProcesses, 4);
      assert.equal(r.metrics.currentCpu, 0);
      assert.equal(r.metrics.cpuUtilization, 100);
      assert.equal(r.records[1].balanceValue, 8000);
      const other = await api("/simulation/status", "GET", {}, two);
      assert.equal(other.processes.length, 0);
      assert.equal(other.records[1].balanceValue, 7500);
    }
    if (name === "memory-contention") {
      assert.equal(s.processes[1].status, "Waiting");
      assert.match(s.processes[1].waitingReason, /Memory/);
      for (let i=0;i<11;i++) await post("/simulation/step");
      assert.equal((await state()).metrics.completedProcesses, 3);
      await post("/simulation/restore-demo");
    }
    if (name === "lock-conflict") {
      assert(s.locks.some((l) => l.status === "WAITING"));
      await post("/transactions/" + s.transactions[0].id + "/rollback");
      assert.equal(
        (await state()).records[0].balanceValue,
        s.records[0].balanceValue,
      );
    }
    if (name === "deadlock") {
      assert(s.deadlock.hasDeadlock);
      await post("/deadlocks/resolve", {
        victimTransactionId: s.deadlock.suggestedVictim.txnId,
      });
      assert(!(await state()).deadlock.hasDeadlock);
    }
  }
  for (
    const p of [
      "processes",
      "processes/logs",
      "settings",
      "transactions",
      "transactions/logs",
      "deadlocks",
      "locks",
      "concurrency/status",
      "records",
      "memory/status",
      "cpu/results",
      "reports/summary",
      "reports/performance",
      "reports/export",
      "health",
    ]
  ) await api("/" + p);
  console.log("Read endpoints OK");
  await post("/simulation/reset");
  const initial = (await state()).records[0];
  const { transaction: t } = await post("/transactions", {
    targetRecordId: initial.id,
    operation: "WRITE",
    deltaValue: 25,
  });
  await post("/transactions/" + t.id + "/execute");
  assert.equal((await state()).records[0].balanceValue, initial.balanceValue);
  await post("/transactions/" + t.id + "/commit");
  assert.equal(
    (await state()).records[0].balanceValue,
    initial.balanceValue + 25,
  );
  console.log("Manual commit OK");
  await post("/simulation/reset");
  const { process: proc } = await post("/processes", {
    name: "Test",
    burstTime: 2,
  });
  await post("/processes/" + proc.id + "/start");
  await post("/memory/allocate", { processId: proc.id, requestedSize: 64 });
  await post("/memory/deallocate", { processId: proc.id });
  await post("/cpu/simulate", { algorithm: "FCFS" });
  await post("/cpu/compare", { timeQuantum: 2 });
  await api("/processes/" + proc.id, "DELETE");
  await post("/memory/configure", { strategy: "BEST_FIT", totalMemory: 2048 });
  await api("/settings", "PUT", { cpuAlgorithm: "RR", tickIntervalMs: 250 });
  await post("/records", {
    recordKey: "TEST",
    recordName: "Six",
    balanceValue: 1,
    dataPayload: "x",
  });
  const rec = (await state()).records.at(-1);
  await api("/records/" + rec.id, "PUT", {
    recordName: "Six",
    balanceValue: 3,
    dataPayload: "y",
  });
  assert.equal((await state()).records.at(-1).balanceValue, 3);
  await post("/concurrency/run-scenario", { mode: "shared-reads" });
  assert.equal((await state()).locks.length, 2);
  await post("/locks/release", {
    transactionId: (await state()).transactions[0].id,
  });
  await post("/locks/acquire", {
    transactionId: (await state()).transactions[0].id,
    recordId: rec.id,
    lockType: "S",
  });
  await post("/deadlocks/simulate");
  await post("/deadlocks/detect");
  await post("/simulation/scenario/normal-execution");
  await post("/simulation/start");
  await post("/simulation/pause");
  await post("/simulation/resume");
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal((await state()).session.tickCount, 1);
  console.log("Additional write endpoints and timer OK");
  for (let i = 0; i < 3; i++) {
    await post("/simulation/scenario/deadlock");
    await post("/simulation/scenario/normal-execution");
    await post("/simulation/start");
    await post("/simulation/pause");
  }
  const other = await api("/simulation/status", "GET", {}, two);
  assert.equal(other.processes.length, 0);
  assert.equal(other.records[1].balanceValue, 7500);
  await post("/simulation/reset");
  await post("/processes", {
    name: "Ready check",
    arrivalTime: 0,
    autoReady: false,
  });
  const started = await post("/simulation/start");
  assert.equal(started.processes[0].status, "Ready");
  await post("/simulation/pause");
  const conflict = (await post("/concurrency/run-scenario", {mode:"read-write"})).state;
  assert.deepEqual(conflict.transactions.map(t=>t.operation), ["READ","WRITE"]);
  assert.equal(conflict.transactions[1].status,"WAITING_LOCK");
  await post("/transactions/"+conflict.transactions[0].id+"/commit");
  assert.equal((await state()).transactions[1].status,"ALLOCATED");
  const before = await state();
  const restored = await post("/simulation/restore-demo");
  assert.deepEqual(restored.records.map(r=>r.balanceValue),[10000,7500,500,25000,100,...before.records.slice(5).map(r=>r.balanceValue)]);
  assert.deepEqual((await state()).records,restored.records);
  console.log("Repeated replacement, isolation, read/write and restore OK");
} catch (e) {
  console.log(
    e.message,
    e.detail,
    e.query?.slice(0, 180),
    e.stack.slice(0, 480),
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
