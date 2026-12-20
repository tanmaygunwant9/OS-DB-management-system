export async function runScenario(engine, scenarioKey) {
  await engine.ensureReady();
  await engine.resetSimulation();

  const recA = engine.records[0]?.id;
  const recB = engine.records[1]?.id || recA;
  const recC = engine.records[2]?.id || recA;
  const recD = engine.records[3]?.id || recA;

  switch (scenarioKey) {
    case "normal-execution": {
      await engine.configureMemory({
        totalMemory: 1024,
        strategy: "FIRST_FIT",
      });
      await engine.updateSettings({ cpuAlgorithm: "FCFS", timeQuantum: 2 });

      await engine.createProcess({
        name: "Ledger Read Worker",
        arrivalTime: 0,
        burstTime: 3,
        priority: 2,
        memoryRequirement: 128,
        dbOperation: "READ",
        targetRecordId: recA,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Account Credit Sync",
        arrivalTime: 1,
        burstTime: 3,
        priority: 1,
        memoryRequirement: 192,
        dbOperation: "WRITE",
        targetRecordId: recB,
        deltaValue: 500,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Inventory Stock Update",
        arrivalTime: 2,
        burstTime: 2,
        priority: 3,
        memoryRequirement: 120,
        dbOperation: "UPDATE",
        targetRecordId: recC,
        deltaValue: -25,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Payroll Audit Check",
        arrivalTime: 3,
        burstTime: 2,
        priority: 2,
        memoryRequirement: 160,
        dbOperation: "READ",
        targetRecordId: recD,
        autoReady: true,
      });

      engine.addActivity(
        "SCENARIO",
        "Loaded Scenario 1: Normal Execution (4 processes targeting distinct records).",
      );
      return {
        scenario: "normal-execution",
        title: "Scenario 1: Normal Execution",
        description:
          "Multiple processes enter Ready Queue, obtain CPU & Memory, execute PostgreSQL transactions, commit, and release resources.",
        state: engine.getFullStatus(),
      };
    }

    case "memory-contention": {
      await engine.configureMemory({
        strategy: "BEST_FIT",
        customBlocks: [
          { size: 128, status: "RESERVED" },
          { size: 200, status: "FREE" },
          { size: 320, status: "FREE" },
          { size: 160, status: "FREE" },
        ],
      });
      await engine.updateSettings({ cpuAlgorithm: "PRIORITY", timeQuantum: 2 });

      await engine.createProcess({
        name: "Heavy Analytics Job",
        arrivalTime: 0,
        burstTime: 4,
        priority: 1,
        memoryRequirement: 300,
        dbOperation: "READ",
        targetRecordId: recA,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Batch Settlement Job",
        arrivalTime: 0,
        burstTime: 4,
        priority: 2,
        memoryRequirement: 280,
        dbOperation: "WRITE",
        targetRecordId: recB,
        deltaValue: 300,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Compact Indexer",
        arrivalTime: 1,
        burstTime: 3,
        priority: 3,
        memoryRequirement: 150,
        dbOperation: "UPDATE",
        targetRecordId: recC,
        deltaValue: 10,
        autoReady: true,
      });

      // Both jobs arrive at tick zero. Admit them before scheduling the CPU.
      const [first, second] = engine.processes;
      await engine.allocateMemoryForProcess(first.id, first.memoryRequirement);
      const attempt = await engine.allocateMemoryForProcess(second.id, second.memoryRequirement);
      if (!attempt.success) {
        second.status = "Waiting";
        second.waitingReason = "Memory: " + attempt.message;
        await engine.logProcessTransition(second.id, "Ready", "Waiting", second.waitingReason);
        engine.addActivity("MEMORY", "P2 is waiting for P1 to release the 320 MB partition.");
      }
      engine.addActivity(
        "SCENARIO",
        "Loaded Scenario 2: Memory Contention (Only one 320 MB block fits the 280-300 MB jobs).",
      );
      return {
        scenario: "memory-contention",
        title: "Scenario 2: Memory Contention",
        description:
          "Processes compete for limited memory partitions; processes exceeding largest free block wait until memory is released.",
        state: engine.getFullStatus(),
      };
    }

    case "lock-conflict": {
      await engine.configureMemory({
        totalMemory: 1024,
        strategy: "FIRST_FIT",
      });
      await engine.updateSettings({ cpuAlgorithm: "RR", timeQuantum: 2 });

      const p1 = await engine.createProcess({
        name: "Writer Alpha Update",
        arrivalTime: 0,
        burstTime: 4,
        priority: 1,
        memoryRequirement: 128,
        dbOperation: "WRITE",
        targetRecordId: recA,
        deltaValue: 400,
        autoReady: true,
      });
      const p2 = await engine.createProcess({
        name: "Concurrent Writer Alpha",
        arrivalTime: 0,
        burstTime: 3,
        priority: 1,
        memoryRequirement: 128,
        dbOperation: "UPDATE",
        targetRecordId: recA,
        deltaValue: -100,
        autoReady: true,
      });

      // Pre-stage lock conflict so user immediately sees T1 holding X-Lock and T2 waiting in queue
      const t1 = engine.transactions.find((t) => t.processId === p1.id);
      const t2 = engine.transactions.find((t) => t.processId === p2.id);
      if (t1 && t2) {
        await engine.executeTransaction(t1.id);
        await engine.executeTransaction(t2.id);
      }

      engine.addActivity(
        "SCENARIO",
        "Loaded Scenario 3: Database Lock Conflict (T1 holds X-Lock on REC-A, T2 waits in queue).",
      );
      return {
        scenario: "lock-conflict",
        title: "Scenario 3: Database Lock Conflict",
        description:
          "T1 holds an Exclusive (X) Lock on REC-A while T2 waits in the lock queue until T1 commits or rolls back.",
        state: engine.getFullStatus(),
      };
    }

    case "deadlock": {
      await engine.configureMemory({
        totalMemory: 1024,
        strategy: "FIRST_FIT",
      });

      const p1 = await engine.createProcess({
        name: "Transfer A -> B",
        arrivalTime: 0,
        burstTime: 5,
        priority: 1,
        memoryRequirement: 128,
        dbOperation: "WRITE",
        targetRecordId: recA,
        deltaValue: -200,
        autoReady: true,
      });
      const p2 = await engine.createProcess({
        name: "Transfer B -> A",
        arrivalTime: 0,
        burstTime: 5,
        priority: 2,
        memoryRequirement: 128,
        dbOperation: "WRITE",
        targetRecordId: recB,
        deltaValue: -150,
        autoReady: true,
      });

      const t1 = engine.transactions.find((t) => t.processId === p1.id);
      const t2 = engine.transactions.find((t) => t.processId === p2.id);

      if (t1 && t2 && recA && recB) {
        await engine.allocateMemoryForProcess(p1.id, p1.memoryRequirement);
        await engine.allocateMemoryForProcess(p2.id, p2.memoryRequirement);

        // T1 acquires X on REC-A, T2 acquires X on REC-B
        await engine.acquireLock({
          recordId: recA,
          transactionId: t1.id,
          lockType: "X",
        });
        await engine.acquireLock({
          recordId: recB,
          transactionId: t2.id,
          lockType: "X",
        });

        // T1 requests X on REC-B (blocked by T2), T2 requests X on REC-A (blocked by T1)
        await engine.acquireLock({
          recordId: recB,
          transactionId: t1.id,
          lockType: "X",
        });
        await engine.acquireLock({
          recordId: recA,
          transactionId: t2.id,
          lockType: "X",
        });

        await engine.detectDeadlocks(true);
      }

      engine.addActivity(
        "SCENARIO",
        "Loaded Scenario 4: Deadlock Cycle (T1 <-> T2 between REC-A and REC-B).",
      );
      return {
        scenario: "deadlock",
        title: "Scenario 4: Deadlock Detection & Recovery",
        description:
          "T1 holds REC-A and waits for REC-B; T2 holds REC-B and waits for REC-A. Wait-For Graph detects the cycle.",
        state: engine.getFullStatus(),
      };
    }

    case "cpu-comparison": {
      await engine.configureMemory({
        totalMemory: 2048,
        strategy: "FIRST_FIT",
      });

      await engine.createProcess({
        name: "OS Telemetry Daemon",
        arrivalTime: 0,
        burstTime: 7,
        priority: 3,
        memoryRequirement: 128,
        dbOperation: "READ",
        targetRecordId: recA,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Quick Auth Lookup",
        arrivalTime: 1,
        burstTime: 2,
        priority: 1,
        memoryRequirement: 64,
        dbOperation: "READ",
        targetRecordId: recB,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Order Settlement",
        arrivalTime: 2,
        burstTime: 5,
        priority: 2,
        memoryRequirement: 192,
        dbOperation: "WRITE",
        targetRecordId: recC,
        deltaValue: 100,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Cache Flush Job",
        arrivalTime: 3,
        burstTime: 1,
        priority: 1,
        memoryRequirement: 64,
        dbOperation: "UPDATE",
        targetRecordId: recD,
        deltaValue: -10,
        autoReady: true,
      });
      await engine.createProcess({
        name: "Report Aggregator",
        arrivalTime: 4,
        burstTime: 4,
        priority: 4,
        memoryRequirement: 256,
        dbOperation: "READ",
        targetRecordId: recA,
        autoReady: true,
      });

      const comparison = await engine.compareCpuAlgorithms({ timeQuantum: 2 });
      const activeResult = await engine.runCpuSimulation({
        algorithm: "SRTF",
        timeQuantum: 2,
      });

      engine.addActivity(
        "SCENARIO",
        "Loaded Scenario 5: CPU Scheduling Comparison across all 5 algorithms.",
      );
      return {
        scenario: "cpu-comparison",
        title: "Scenario 5: CPU Scheduling Comparison",
        description:
          "Mixed workload comparing FCFS, SJF, SRTF, Round Robin, and Priority Scheduling.",
        comparison,
        cpuResult: activeResult,
        state: engine.getFullStatus(),
      };
    }

    default:
      throw new Error(`Unknown scenario: ${scenarioKey}`);
  }
}
