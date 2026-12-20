import { runScenario as scenario } from "./scenario.js";

class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}
function requireFields(fields) {
  return (req, _res, next) => {
    const missing = fields.filter((field) => {
      const value = req.body[field];
      return value === undefined || value === null || value === "";
    });
    if (missing.length > 0) {
      return next(
        new AppError(`Missing required fields: ${missing.join(", ")}`, 400),
      );
    }
    return next();
  };
}

function parsePositiveInt(value, fieldName, min = 1, max = 1000000) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new AppError(
      `${fieldName} must be an integer between ${min} and ${max}`,
      400,
    );
  }
  return parsed;
}

function parseNonNegativeInt(value, fieldName, max = 1000000) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > max) {
    throw new AppError(
      `${fieldName} must be a non-negative integer <= ${max}`,
      400,
    );
  }
  return parsed;
}

export async function dispatch(engine, method, path, query, body) {
  const runScenario = (name) => scenario(engine, name);
  const req = { body, query, params: {} };
  const headers = {};
  let status = 200, data;
  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(value) {
      data = value;
    },
    setHeader(name, value) {
      headers[name] = value;
    },
    send(value) {
      data = value;
    },
  };
  function next(err) {
    if (err) throw err;
  }
  const routes = [];
  function route(verb, pattern, ...handlers) {
    routes.push({ verb, pattern, handlers });
  }
  route("GET", "/concurrency/status", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      const activeLocks = engine.lockManager.getActiveLocks();
      const granted = activeLocks.filter((l) => l.status === "GRANTED");
      const waiting = activeLocks.filter((l) => l.status === "WAITING");

      const activeTransactions = engine.transactions.filter((t) =>
        ["RESOURCE_REQUESTED", "ALLOCATED", "EXECUTING", "DB_ACCESS"].includes(
          t.status,
        )
      );
      const waitingTransactions = engine.transactions.filter((t) =>
        t.status === "WAITING_LOCK"
      );

      const conflicts = waiting.map((w) => {
        const holders = granted.filter((g) => g.recordId === w.recordId);
        return {
          waitingLockId: w.id,
          waitingTxnId: w.transactionId,
          waitingTxnCode: w.txnCode,
          requestedLockType: w.lockType,
          recordId: w.recordId,
          recordKey: w.recordKey,
          heldBy: holders.map((h) => ({
            txnId: h.transactionId,
            txnCode: h.txnCode,
            lockType: h.lockType,
          })),
        };
      });

      res.json({
        success: true,
        activeTransactions,
        waitingTransactions,
        grantedLocks: granted,
        waitingLocks: waiting,
        conflicts,
        transactions: engine.transactions,
        records: engine.records,
      });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/concurrency/run-scenario", async (req, res, next) => {
    try {
      const mode = req.body?.mode || "read-write";
      if (mode === "shared-reads" || mode === "read-write") {
        await engine.resetSimulation();

        const recA = engine.records[0]?.id;
        const t1 = await engine.createTransaction({
          txnType: "SHARED_READ_1",
          targetRecordId: recA,
          operation: "READ",
        });
        const t2 = await engine.createTransaction({
          txnType: mode === "shared-reads" ? "SHARED_READ_2" : "WAITING_WRITER",
          targetRecordId: recA,
          operation: mode === "shared-reads" ? "READ" : "WRITE",
          deltaValue: mode === "shared-reads" ? 0 : 100,
        });
        await engine.executeTransaction(t1.id);
        await engine.executeTransaction(t2.id);
        return res.json({
          success: true,
          mode,
          message: mode === "read-write" ? "T2 waits for T1 to release its shared lock." :
            "Two concurrent READ transactions acquired compatible S-Locks on REC-A.",
          state: engine.getFullStatus(),
        });
      }

      const result = await runScenario("lock-conflict");
      return res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/cpu/simulate", async (req, res, next) => {
    try {
      const allowed = ["FCFS", "SJF", "SRTF", "RR", "PRIORITY"];
      const algo = String(req.body.algorithm || engine.cpuAlgorithm)
        .toUpperCase();
      if (!allowed.includes(algo)) {
        throw new AppError(
          `algorithm must be one of ${allowed.join(", ")}`,
          400,
        );
      }

      const result = await engine.runCpuSimulation({
        algorithm: algo,
        timeQuantum: req.body.timeQuantum,
        customProcesses: req.body.processes,
      });
      res.json({ success: true, result });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/cpu/results", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      if (!engine.lastCpuResult && engine.processes.length > 0) {
        await engine.runCpuSimulation({
          algorithm: engine.cpuAlgorithm,
          timeQuantum: engine.timeQuantum,
        });
      }
      res.json({
        success: true,
        result: engine.lastCpuResult,
        liveGantt: engine.ganttTimeline,
      });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/cpu/compare", async (req, res, next) => {
    try {
      const comparison = await engine.compareCpuAlgorithms({
        timeQuantum: req.body.timeQuantum,
        customProcesses: req.body.processes,
      });
      res.json({ success: true, comparison });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/deadlocks", async (_req, res, next) => {
    try {
      const snapshot = await engine.detectDeadlocks(false);
      res.json({ success: true, ...snapshot });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/deadlocks/detect", async (_req, res, next) => {
    try {
      const snapshot = await engine.detectDeadlocks(true);
      res.json({ success: true, ...snapshot });
    } catch (err) {
      next(err);
    }
  });

  route(
    "POST",
    "/deadlocks/resolve",
    requireFields(["victimTransactionId"]),
    async (req, res, next) => {
      try {
        const snapshot = await engine.resolveDeadlock(
          req.body.victimTransactionId,
        );
        res.json({ success: true, ...snapshot });
      } catch (err) {
        next(err);
      }
    },
  );

  route("POST", "/deadlocks/simulate", async (_req, res, next) => {
    try {
      const result = await runScenario("deadlock");
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/locks", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      res.json({
        success: true,
        locks: engine.lockManager.getActiveLocks(),
        records: engine.records,
        transactions: engine.transactions,
      });
    } catch (err) {
      next(err);
    }
  });

  route(
    "POST",
    "/locks/acquire",
    requireFields(["recordId", "transactionId", "lockType"]),
    async (req, res, next) => {
      try {
        const outcome = await engine.acquireLock({
          recordId: req.body.recordId,
          transactionId: req.body.transactionId,
          lockType: req.body.lockType,
        });
        res.json({
          success: true,
          ...outcome,
          locks: engine.lockManager.getActiveLocks(),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  route("POST", "/locks/release", async (req, res, next) => {
    try {
      const result = await engine.releaseLock({
        lockId: req.body.lockId,
        transactionId: req.body.transactionId,
      });
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/memory/status", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      res.json({ success: true, memory: engine.getMemoryStatus() });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/memory/configure", async (req, res, next) => {
    try {
      const allowed = ["FIRST_FIT", "BEST_FIT", "WORST_FIT"];
      if (
        req.body.strategy &&
        !allowed.includes(String(req.body.strategy).toUpperCase())
      ) {
        throw new AppError(
          `strategy must be one of ${allowed.join(", ")}`,
          400,
        );
      }
      const memory = await engine.configureMemory({
        totalMemory: req.body.totalMemory
          ? parsePositiveInt(req.body.totalMemory, "totalMemory", 256, 65536)
          : undefined,
        strategy: req.body.strategy,
        customBlocks: req.body.blocks,
      });
      res.json({ success: true, memory });
    } catch (err) {
      next(err);
    }
  });

  route(
    "POST",
    "/memory/allocate",
    requireFields(["processId"]),
    async (req, res, next) => {
      try {
        const result = await engine.allocateMemoryForProcess(
          req.body.processId,
          req.body.requestedSize,
          req.body.strategy,
        );
        res.json({ success: result.success, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  route(
    "POST",
    "/memory/deallocate",
    requireFields(["processId"]),
    async (req, res, next) => {
      try {
        const result = await engine.deallocateMemoryForProcess(
          req.body.processId,
        );
        res.json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  route("GET", "/processes", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      res.json({ success: true, processes: engine.processes });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/processes/logs", async (req, res, next) => {
    try {
      const logs = await engine.getProcessLogs(req.query.processId || null);
      res.json({ success: true, logs });
    } catch (err) {
      next(err);
    }
  });

  route(
    "POST",
    "/processes",
    requireFields(["name"]),
    async (req, res, next) => {
      try {
        const arrivalTime = req.body.arrivalTime !== undefined
          ? parseNonNegativeInt(req.body.arrivalTime, "arrivalTime", 1000)
          : 0;
        const burstTime = req.body.burstTime !== undefined
          ? parsePositiveInt(req.body.burstTime, "burstTime", 1, 200)
          : 4;
        const priority = req.body.priority !== undefined
          ? parsePositiveInt(req.body.priority, "priority", 1, 20)
          : 1;
        const memoryRequirement = req.body.memoryRequirement !== undefined
          ? parsePositiveInt(
            req.body.memoryRequirement,
            "memoryRequirement",
            16,
            4096,
          )
          : 128;

        const dbOp = String(req.body.dbOperation || "READ").toUpperCase();
        if (!["READ", "WRITE", "UPDATE"].includes(dbOp)) {
          throw new AppError("dbOperation must be READ, WRITE, or UPDATE", 400);
        }

        const proc = await engine.createProcess({
          name: String(req.body.name),
          arrivalTime,
          burstTime,
          priority,
          memoryRequirement,
          dbOperation: dbOp,
          targetRecordId: req.body.targetRecordId,
          deltaValue: req.body.deltaValue,
          autoReady: Boolean(req.body.autoReady),
          createTransaction: req.body.createTransaction !== false,
        });

        res.status(201).json({ success: true, process: proc });
      } catch (err) {
        next(err);
      }
    },
  );

  route("POST", "/processes/:id/start", async (req, res, next) => {
    try {
      const proc = await engine.startProcess(req.params.id);
      res.json({ success: true, process: proc });
    } catch (err) {
      next(err);
    }
  });

  route("DELETE", "/processes/:id", async (req, res, next) => {
    try {
      await engine.deleteProcess(req.params.id);
      res.json({ success: true, message: "Process deleted" });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/records", async (_req, res, next) => {
    try {
      await engine.ensureReady();

      res.json({ success: true, records: engine.records });
    } catch (err) {
      next(err);
    }
  });

  route(
    "POST",
    "/records",
    requireFields(["recordKey", "recordName"]),
    async (req, res, next) => {
      try {
        const record = await engine.createRecord(req.body);
        res.status(201).json({ success: true, record });
      } catch (err) {
        next(err);
      }
    },
  );

  route(
    "PUT",
    "/records/:id",
    requireFields(["recordName", "balanceValue"]),
    async (req, res, next) => {
      try {
        const record = await engine.updateRecord(req.params.id, req.body);
        res.json({ success: true, record });
      } catch (err) {
        next(err);
      }
    },
  );

  route("GET", "/reports/summary", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      res.json({
        success: true,
        summary: engine.getReportsSummary(),
        cpuHistory: engine.cpuHistory,
        memoryHistory: engine.memoryHistory,
      });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/reports/performance", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      const comparison = engine.processes.length > 0
        ? await engine.compareCpuAlgorithms({ timeQuantum: engine.timeQuantum })
        : [];

      const statusDistribution = [
        "New",
        "Ready",
        "Running",
        "Waiting",
        "Blocked",
        "Completed",
        "Terminated",
      ].map((status) => ({
        name: status,
        count: engine.processes.filter((p) => p.status === status).length,
      }));

      const txnBreakdown = [
        "COMMITTED",
        "ROLLED_BACK",
        "WAITING_LOCK",
        "EXECUTING",
        "CREATED",
      ].map((status) => ({
        name: status,
        count: engine.transactions.filter((t) => t.status === status).length,
      }));

      res.json({
        success: true,
        summary: engine.getReportsSummary(),
        algorithmComparison: comparison,
        statusDistribution,
        txnBreakdown,
        processes: engine.processes,
        transactions: engine.transactions,
      });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/reports/export", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      const summary = engine.getReportsSummary();
      const rows = [
        ["Metric", "Value"],
        ["Total Processes", summary.totalProcesses],
        ["Running Processes", summary.runningProcesses],
        ["Waiting Processes", summary.waitingProcesses],
        ["Completed Processes", summary.completedProcesses],
        ["CPU Utilization (%)", summary.cpuUtilization],
        ["Memory Utilization (%)", summary.memoryUtilization],
        ["Average Waiting Time", summary.avgWaitingTime],
        ["Average Turnaround Time", summary.avgTurnaroundTime],
        ["Active Transactions", summary.activeTransactions],
        ["Committed Transactions", summary.committedTransactions],
        ["Rolled Back Transactions", summary.rolledBackTransactions],
        ["Transaction Success Rate (%)", summary.transactionSuccessRate],
        ["Transaction Failure Rate (%)", summary.transactionFailureRate],
        ["Deadlocks Detected", summary.deadlockCount],
        [
          "Average Transaction Execution (ms)",
          summary.avgTransactionExecutionMs,
        ],
        ["Active Locks", summary.activeLocks],
        [],
        [
          "PID",
          "Process Name",
          "Arrival",
          "Burst",
          "Priority",
          "Memory (MB)",
          "DB Op",
          "Status",
          "Completion",
          "Turnaround",
          "Waiting",
          "Response",
        ],
      ];

      for (const p of engine.processes) {
        rows.push([
          p.pidCode,
          `"${
            String(p.name).replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""')
          }"`,
          p.arrivalTime,
          p.burstTime,
          p.priority,
          p.memoryRequirement,
          p.dbOperation,
          p.status,
          p.completionTime ?? "",
          p.turnaroundTime ?? "",
          p.waitingTime ?? "",
          p.responseTime ?? "",
        ]);
      }

      const csv = rows.map((r) => r.join(",")).join("\n");
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="os-db-manager-report.csv"',
      );
      res.send(csv);
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/settings", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      res.json({
        success: true,
        settings: {
          cpuAlgorithm: engine.cpuAlgorithm,
          timeQuantum: engine.timeQuantum,
          memoryStrategy: engine.memoryStrategy,
          totalMemory: engine.totalMemory,
          tickIntervalMs: engine.tickIntervalMs,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  route("PUT", "/settings", async (req, res, next) => {
    try {
      const state = await engine.updateSettings(req.body);
      res.json({ success: true, settings: state.session });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/simulation/status", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      res.json({ success: true, ...engine.getFullStatus() });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/simulation/start", async (_req, res, next) => {
    try {
      const state = await engine.startSimulation();
      res.json({ success: true, ...state });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/simulation/pause", async (_req, res, next) => {
    try {
      const state = await engine.pauseSimulation();
      res.json({ success: true, ...state });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/simulation/resume", async (_req, res, next) => {
    try {
      const state = await engine.resumeSimulation();
      res.json({ success: true, ...state });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/simulation/restore-demo", async (_req, res, next) => {
    try {
      if (engine.status === "RUNNING") throw Error("Pause the simulation first.");
      const balances = new Map([["REC-A", 10000], ["REC-B", 7500], ["REC-C", 500],
        ["REC-D", 25000], ["REC-E", 100]]);
      await engine.resetSimulation();
      for (const record of engine.records) {
        const balanceValue = balances.get(record.recordKey);
        if (balanceValue !== undefined && Number(record.balanceValue) !== balanceValue) {
          await engine.updateRecord(record.id, { ...record, balanceValue });
        }
      }
      res.json({ success: true, ...engine.getFullStatus() });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/simulation/reset", async (_req, res, next) => {
    try {
      const state = await engine.resetSimulation();
      res.json({ success: true, ...state });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/simulation/step", async (_req, res, next) => {
    try {
      const state = await engine.step();
      res.json({ success: true, ...state });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/simulation/scenario/:name", async (req, res, next) => {
    try {
      const result = await runScenario(req.params.name);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/transactions", async (_req, res, next) => {
    try {
      await engine.ensureReady();
      res.json({ success: true, transactions: engine.transactions });
    } catch (err) {
      next(err);
    }
  });

  route("GET", "/transactions/logs", async (req, res, next) => {
    try {
      const logs = await engine.getTransactionLogs(
        req.query.transactionId || null,
      );
      res.json({ success: true, logs });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/transactions", async (req, res, next) => {
    try {
      const op = String(req.body.operation || "READ").toUpperCase();
      if (!["READ", "WRITE", "UPDATE"].includes(op)) {
        throw new AppError("operation must be READ, WRITE, or UPDATE", 400);
      }
      const transaction = await engine.createTransaction({
        processId: req.body.processId,
        txnType: req.body.txnType,
        targetRecordId: req.body.targetRecordId,
        operation: op,
        deltaValue: req.body.deltaValue,
      });
      res.status(201).json({ success: true, transaction });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/transactions/:id/execute", async (req, res, next) => {
    try {
      const result = await engine.executeTransaction(req.params.id);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/transactions/:id/commit", async (req, res, next) => {
    try {
      const result = await engine.commitTransaction(req.params.id);
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  route("POST", "/transactions/:id/rollback", async (req, res, next) => {
    try {
      const result = await engine.rollbackTransaction(
        req.params.id,
        req.body?.reason || "Manual rollback",
      );
      res.json({ success: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  if (method === "GET" && path === "/health") {
    return { status, headers, data: { success: true, database: "connected" } };
  }
  for (const { verb, pattern, handlers } of routes) {
    if (verb !== method) continue;
    const parts = pattern.split("/"), actual = path.split("/");
    if (
      parts.length !== actual.length ||
      !parts.every((p, i) => p.startsWith(":") || p === actual[i])
    ) continue;
    parts.forEach((p, i) => {
      if (p.startsWith(":")) req.params[p.slice(1)] = actual[i];
    });
    for (const handler of handlers) await handler(req, res, next);
    return { status, headers, data };
  }
  throw new AppError("Unknown endpoint", 404);
}
