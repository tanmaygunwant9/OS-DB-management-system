import { compareAllAlgorithms, simulateCpuScheduling } from "./cpuScheduler.js";
import {
  allocateMemory,
  computeMemoryStats,
  createDefaultBlocks,
  deallocateMemory,
} from "./memoryManager.js";
import { LockManager } from "./lockManager.js";
import { detectDeadlock } from "./deadlockDetector.js";

export class SimulationEngine {
  constructor() {
    this.processEvents = [];
    this.transactionEvents = [];
    this.allocations = [];
    this.command = null;
    this.localId = 1;
    this.sessionId = null;
    this.status = "IDLE"; // IDLE | RUNNING | PAUSED | COMPLETED
    this.cpuAlgorithm = "FCFS";
    this.timeQuantum = 2;
    this.memoryStrategy = "FIRST_FIT";
    this.totalMemory = 1024;
    this.tickIntervalMs = 1000;
    this.tickCount = 0;

    this.processes = [];
    this.memoryBlocks = createDefaultBlocks(1024);
    this.transactions = [];
    this.records = [];
    this.lockManager = new LockManager();
    this.deadlocks = [];
    this.activityLogs = [];
    this.cpuHistory = [];
    this.memoryHistory = [];
    this.ganttTimeline = [];

    this.currentRunningPid = null;
    this.rrQuantumRemaining = 0;
    this.nextTickAt = 0;
    this.nextPidSeq = 1;
    this.nextTxnSeq = 1;
  }

  async ensureReady() {
    if (!this.sessionId) throw new Error("Session not initialized");
  }

  async persistMemoryBlocks() {

    this.memoryBlocks.forEach((block, i) => {
      block.blockIndex = i;
    });
  }

  addActivity(category, message, meta = {}) {
    this.activityLogs.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tick: this.tickCount,
      category,
      message,
      meta,
      timestamp: new Date().toISOString(),
    });
    if (this.activityLogs.length > 100) {
      this.activityLogs.length = 100;
    }
  }

  async logProcessTransition(processId,fromStatus,toStatus,message) {
    const p=this.processes.find(p=>p.id===processId);
    this.processEvents.unshift({id:this.localId++,process_id:processId,from_status:fromStatus,to_status:toStatus,message,tick:this.tickCount,pid_code:p?.pidCode,process_name:p?.name});
    this.processEvents.length=Math.min(this.processEvents.length,300);
  }
  async logTransactionAcid(transactionId,acidProperty,stage,details) {
    const txn=this.transactions.find(t=>t.id===transactionId);
    this.transactionEvents.unshift({id:this.localId++, transaction_id:transactionId,txn_code:txn?.txnCode,acid_property:acidProperty,stage,details});
    this.transactionEvents.length=Math.min(this.transactionEvents.length,300);
  }
  async logResourceAllocation(processId,resourceType,resourceLabel,amount){
    this.allocations.push({processId,resourceType,resourceLabel,amount});
  }
  async releaseResourceAllocations(processId){
    this.allocations=this.allocations.filter(a=>a.processId!==processId);
  }

  // ==================== PROCESS MANAGEMENT ====================

  async createProcess(data) {
    await this.ensureReady();
    const pidCode = `P${this.nextPidSeq++}`;
    const targetRecordId = data.targetRecordId
      ? Number(data.targetRecordId)
      : (this.records[0]?.id || null);
    if (targetRecordId && !this.records.some((r) => r.id === targetRecordId)) {
      throw new Error("Unknown record");
    }
    const recordObj = this.records.find((r) => r.id === targetRecordId) || null;
    const burstTime = Math.max(1, Number(data.burstTime || 4));
    const arrivalTime = Math.max(0, Number(data.arrivalTime ?? this.tickCount));
    const priority = Math.max(1, Number(data.priority || 1));
    const memoryRequirement = Math.max(
      16,
      Number(data.memoryRequirement || 128),
    );
    const dbOperation = String(data.dbOperation || "READ").toUpperCase();
    const initialStatus = data.autoReady ? "Ready" : "New";

    

    const proc = {
      id: this.localId++,
      pidCode,
      name: data.name.trim(),
      arrivalTime,
      burstTime,
      remainingTime: burstTime,
      priority,
      memoryRequirement,
      dbOperation,
      targetRecordId,
      targetRecordKey: recordObj?.recordKey || null,
      status: initialStatus,
      waitingReason: null,
      startTime: null,
      completionTime: null,
      turnaroundTime: null,
      waitingTime: null,
      responseTime: null,
      createdAt: new Date().toISOString(),
    };

    this.processes.push(proc);
    await this.logProcessTransition(
      proc.id,
      null,
      initialStatus,
      `Process ${pidCode} (${proc.name}) created.`,
    );
    this.addActivity(
      "PROCESS",
      `Created ${pidCode}: ${proc.name} (${proc.memoryRequirement} MB, ${proc.dbOperation} ${
        proc.targetRecordKey || ""
      })`,
    );

    // Also create linked transaction record if requested
    if (data.createTransaction !== false) {
      await this.createTransaction({
        processId: proc.id,
        txnType: `${dbOperation}_TXN`,
        targetRecordId,
        operation: dbOperation,
        deltaValue: data.deltaValue ??
          (dbOperation === "READ" ? 0 : dbOperation === "WRITE" ? 250 : -150),
      });
    }

    return proc;
  }

  async startProcess(processId) {
    await this.ensureReady();
    const proc = this.processes.find((p) => p.id === Number(processId));
    if (!proc) throw new Error("Process not found");

    if (
      proc.status === "New" || proc.status === "Waiting" ||
      proc.status === "Blocked"
    ) {
      const prev = proc.status;
      proc.status = "Ready";
      proc.waitingReason = null;
      
      await this.logProcessTransition(
        proc.id,
        prev,
        "Ready",
        `Process ${proc.pidCode} transitioned to Ready Queue.`,
      );
      this.addActivity(
        "PROCESS",
        `${proc.pidCode} moved from ${prev} to Ready Queue.`,
      );
    }
    return proc;
  }

  async deleteProcess(processId) {
    await this.ensureReady();
    const id = Number(processId);
    const proc = this.processes.find((p) => p.id === id);
    if (!proc) throw new Error("Process not found");

    // Release memory and linked transactions/locks cleanly
    deallocateMemory(this.memoryBlocks, id);
    await this.persistMemoryBlocks();

    const linkedTxns = this.transactions.filter((t) => t.processId === id);
    for (const t of linkedTxns) {
      await this.releaseTransactionLocksAndMemory(t);
      
    }

    
    this.processes = this.processes.filter((p) => p.id !== id);
    this.transactions = this.transactions.filter((t) => t.processId !== id);
    if (this.currentRunningPid === id) {
      this.currentRunningPid = null;
    }
    this.addActivity(
      "PROCESS",
      `Deleted process ${proc.pidCode} (${proc.name}) and released its resources.`,
    );
    return true;
  }

  async getProcessLogs(id=null){
    return this.processEvents.filter(e=>!id||e.process_id===Number(id)).slice(0,100);
  }

  // ==================== CPU SCHEDULING ====================

  async runCpuSimulation({ algorithm, timeQuantum, customProcesses }) {
    await this.ensureReady();
    const algo = algorithm || this.cpuAlgorithm;
    const quantum = timeQuantum || this.timeQuantum;

    if (algorithm) this.cpuAlgorithm = algo.toUpperCase();
    if (timeQuantum) this.timeQuantum = Math.max(1, Number(timeQuantum));

    const source = customProcesses && customProcesses.length > 0
      ? customProcesses
      : this.processes;
    if (source.length === 0) {
      return {
        algorithm: this.cpuAlgorithm,
        timeQuantum: this.timeQuantum,
        ganttChart: [],
        processMetrics: [],
        summary: {
          avgWaitingTime: 0,
          avgTurnaroundTime: 0,
          avgResponseTime: 0,
          cpuUtilization: 0,
          totalMakespan: 0,
          throughput: 0,
        },
      };
    }

    const result = simulateCpuScheduling(
      source,
      this.cpuAlgorithm,
      this.timeQuantum,
    );
    this.lastCpuResult = result;
    this.addActivity(
      "CPU",
      `Executed ${this.cpuAlgorithm} scheduling on ${source.length} processes (Avg Wait: ${result.summary.avgWaitingTime}, CPU Util: ${result.summary.cpuUtilization}%).`,
    );
    return result;
  }

  async compareCpuAlgorithms({ timeQuantum, customProcesses }) {
    await this.ensureReady();
    const source = customProcesses && customProcesses.length > 0
      ? customProcesses
      : this.processes;
    if (source.length === 0) return [];
    return compareAllAlgorithms(source, timeQuantum || this.timeQuantum);
  }

  // ==================== MEMORY MANAGEMENT ====================

  getMemoryStatus() {
    const stats = computeMemoryStats(this.memoryBlocks);
    return {
      strategy: this.memoryStrategy,
      ...stats,
      blocks: this.memoryBlocks.map((b) => {
        const proc = this.processes.find((p) => p.id === b.processId);
        return {
          ...b,
          processCode: proc?.pidCode || null,
          processName: proc?.name || null,
          internalFragmentation: b.status === "ALLOCATED"
            ? Math.max(0, b.size - b.requestedSize)
            : 0,
        };
      }),
    };
  }

  async configureMemory({ totalMemory, strategy, customBlocks }) {
    await this.ensureReady();
    if (strategy) {
      this.memoryStrategy = strategy.toUpperCase();
    }
    if (totalMemory) {
      this.totalMemory = Math.max(256, Number(totalMemory));
    }
    if (Array.isArray(customBlocks) && customBlocks.length > 0) {
      let cursor = 0;
      this.memoryBlocks = customBlocks.map((blk, idx) => {
        const size = Math.max(16, Number(blk.size));
        const status = blk.status === "RESERVED" ? "RESERVED" : "FREE";
        const item = {
          blockIndex: idx,
          startAddress: cursor,
          size,
          requestedSize: status === "RESERVED" ? size : 0,
          status,
          processId: null,
        };
        cursor += size;
        return item;
      });
      this.totalMemory = cursor;
    } else if (totalMemory) {
      this.memoryBlocks = createDefaultBlocks(this.totalMemory);
    }

    await this.persistMemoryBlocks();

    this.addActivity(
      "MEMORY",
      `Memory configured (${this.totalMemory} MB, ${this.memoryStrategy}, ${this.memoryBlocks.length} blocks).`,
    );
    return this.getMemoryStatus();
  }

  async allocateMemoryForProcess(
    processId,
    requestedSize,
    strategyOverride = null,
  ) {
    await this.ensureReady();
    const id = Number(processId);
    const proc = this.processes.find((p) => p.id === id);
    if (!proc) throw new Error("Process not found");
    const strategy = (strategyOverride || this.memoryStrategy).toUpperCase();
    const size = Number(requestedSize || proc?.memoryRequirement || 128);

    const outcome = allocateMemory(this.memoryBlocks, id, size, strategy);
    if (outcome.success) {
      if (!outcome.alreadyAllocated) await this.persistMemoryBlocks();
      if (proc && !outcome.alreadyAllocated) {
        await this.logResourceAllocation(
          proc.id,
          "MEMORY",
          `Block-${outcome.allocatedBlock.blockIndex}`,
          size,
        );
        this.addActivity(
          "MEMORY",
          `Allocated ${size} MB in Block #${outcome.allocatedBlock.blockIndex} (${outcome.allocatedBlock.size} MB) to ${proc.pidCode} via ${strategy}.`,
        );
      }
    } else if (proc) {
      this.addActivity(
        "MEMORY",
        `${proc.pidCode} memory allocation failed (${size} MB): ${outcome.message}`,
      );
    }

    return {
      ...outcome,
      memoryStatus: this.getMemoryStatus(),
    };
  }

  async deallocateMemoryForProcess(processId) {
    await this.ensureReady();
    const id = Number(processId);
    const proc = this.processes.find((p) => p.id === id);
    const result = deallocateMemory(this.memoryBlocks, id);
    await this.persistMemoryBlocks();
    if (proc && result.releasedCount > 0) {
      await this.releaseResourceAllocations(id);
      this.addActivity(
        "MEMORY",
        `Deallocated ${result.freedBytes} MB from ${proc.pidCode}.`,
      );
      // Wake up processes waiting for memory
      await this.retryWaitingMemoryProcesses();
    }
    return {
      ...result,
      memoryStatus: this.getMemoryStatus(),
    };
  }

  async retryWaitingMemoryProcesses() {
    const waitingMem = this.processes.filter(
      (p) =>
        p.status === "Waiting" &&
        String(p.waitingReason || "").includes("Memory"),
    );
    for (const proc of waitingMem) {
      const stats = computeMemoryStats(this.memoryBlocks);
      if (stats.largestFreeBlock >= proc.memoryRequirement) {
        proc.status = "Ready";
        proc.waitingReason = null;
        
        await this.logProcessTransition(
          proc.id,
          "Waiting",
          "Ready",
          `Memory became available; ${proc.pidCode} moved to Ready.`,
        );
        this.addActivity(
          "PROCESS",
          `Memory freed: ${proc.pidCode} moved from Waiting to Ready.`,
        );
      }
    }
  }

  // ==================== TRANSACTION MANAGEMENT (STAGED CHANGES AND ATOMIC COMMIT) ====================

  async createTransaction(data) {
    await this.ensureReady();
    const txnCode = `T${this.nextTxnSeq++}`;
    const processId = data.processId ? Number(data.processId) : null;
    const proc = processId
      ? this.processes.find((p) => p.id === processId)
      : null;
    const targetRecordId = data.targetRecordId
      ? Number(data.targetRecordId)
      : (proc?.targetRecordId || this.records[0]?.id || null);
    if (targetRecordId && !this.records.some((r) => r.id === targetRecordId)) {
      throw new Error("Unknown record");
    }
    const recordObj = this.records.find((r) => r.id === targetRecordId) || null;
    const operation = String(data.operation || proc?.dbOperation || "READ")
      .toUpperCase();
    const deltaValue = Number(
      data.deltaValue ??
        (operation === "READ" ? 0 : operation === "WRITE" ? 500 : -200),
    );
    if (processId && !proc) throw new Error("Unknown process");
    const txnType = data.txnType || `${operation}_RECORD`;

    

    const txn = {
      id: this.localId++,
      txnCode,
      processId,
      pidCode: proc?.pidCode || null,
      txnType,
      targetRecordId,
      targetRecordKey: recordObj?.recordKey || null,
      operation,
      deltaValue,
      status: "CREATED",
      lifecycleStage: 1,
      startTime: null,
      completionTime: null,
      executionMs: null,
      errorMessage: null,
      createdAt: new Date().toISOString(),
    };

    this.transactions.push(txn);
    await this.logTransactionAcid(
      txn.id,
      "LIFECYCLE",
      "CREATED",
      `Transaction ${txnCode} created for ${operation} on ${
        txn.targetRecordKey || "N/A"
      }.`,
    );
    this.addActivity(
      "TRANSACTION",
      `Created ${txnCode} (${operation} on ${txn.targetRecordKey || "N/A"})`,
    );
    return txn;
  }

  async updateTransactionState(txn, status, stage, extra = {}) {
    txn.status = status;
    txn.lifecycleStage = stage;
    if (extra.startTime !== undefined) txn.startTime = extra.startTime;
    if (extra.completionTime !== undefined) {
      txn.completionTime = extra.completionTime;
    }
    if (extra.executionMs !== undefined) txn.executionMs = extra.executionMs;
    if (extra.errorMessage !== undefined) txn.errorMessage = extra.errorMessage;

    
  }

  async executeTransaction(txnId) {
    await this.ensureReady();
    const txn = this.transactions.find((t) => t.id === Number(txnId));
    if (!txn) throw new Error("Transaction not found");
    if (txn.status === "COMMITTED" || txn.status === "ROLLED_BACK") {
      throw new Error(`Transaction ${txn.txnCode} is already ${txn.status}`);
    }

    const startNow = new Date();
    await this.updateTransactionState(txn, "RESOURCE_REQUESTED", 2, {
      startTime: startNow.toISOString(),
      errorMessage: null,
    });
    await this.logTransactionAcid(
      txn.id,
      "LIFECYCLE",
      "RESOURCE_REQUESTED",
      `${txn.txnCode} requested CPU, Memory, and Lock resources.`,
    );

    // Check associated process memory if linked
    if (txn.processId) {
      const proc = this.processes.find((p) => p.id === txn.processId);
      if (proc) {
        const memRes = await this.allocateMemoryForProcess(
          proc.id,
          proc.memoryRequirement,
        );
        if (!memRes.success) {
          proc.status = "Waiting";
          proc.waitingReason = memRes.message;
          
          await this.updateTransactionState(txn, "RESOURCE_REQUESTED", 2, {
            errorMessage: memRes.message,
          });
          return { transaction: txn, blocked: true, reason: memRes.message };
        }
      }
    }

    await this.updateTransactionState(txn, "ALLOCATED", 3);
    await this.logTransactionAcid(
      txn.id,
      "LIFECYCLE",
      "ALLOCATED",
      `CPU & Memory allocated for ${txn.txnCode}.`,
    );

    // Acquire required DB lock (S for READ, X for WRITE/UPDATE)
    const lockType = txn.operation === "READ" ? "S" : "X";
    if (txn.targetRecordId) {
      const lockOutcome = await this.acquireLock({
        recordId: txn.targetRecordId,
        transactionId: txn.id,
        lockType,
      });

      if (!lockOutcome.granted) {
        await this.updateTransactionState(txn, "WAITING_LOCK", 4, {
          errorMessage:
            `Waiting for ${lockType}-Lock on ${txn.targetRecordKey}`,
        });
        await this.logTransactionAcid(
          txn.id,
          "ISOLATION",
          "WAITING_LOCK",
          `${txn.txnCode} blocked waiting for ${lockType}-Lock on ${txn.targetRecordKey}.`,
        );
        if (txn.processId) {
          const proc = this.processes.find((p) => p.id === txn.processId);
          if (proc) {
            proc.status = "Blocked";
            proc.waitingReason =
              `Waiting for ${lockType}-Lock on ${txn.targetRecordKey}`;
            
          }
        }
        return {
          transaction: txn,
          blocked: true,
          lockConflict: true,
          waitingFor: lockOutcome.waitingFor,
        };
      }
    }

    // Stage an operation until explicit commit
    await this.updateTransactionState(txn, "EXECUTING", 4);
    await this.logTransactionAcid(
      txn.id,
      "ATOMICITY",
      "BEGIN",
      `Operation staging started for ${txn.txnCode}.`,
    );

    await this.updateTransactionState(txn, "DB_ACCESS", 5);
    const record = this.records.find((r) => r.id === txn.targetRecordId);
    if (!record) throw new Error("Select a valid record");
    const balance = Number(record.balanceValue);
    const pending = balance +
      (txn.operation === "READ" ? 0 : Number(txn.deltaValue));
    if (pending < 0) {
      return this.rollbackTransaction(txn.id, "Negative balance");
    }
    txn.expectedVersion = record.version;
    await this.logTransactionAcid(
      txn.id,
      "ISOLATION",
      "DB_ACCESS",
      `Staged ${txn.operation} on ${record.recordKey}: ${balance} → ${pending}. Awaiting commit or rollback.`,
    );
    this.addActivity(
      "TRANSACTION",
      `${txn.txnCode} staged. Awaiting commit or rollback.`,
    );
    return { transaction: txn, awaitingCommit: true };
  }

  async commitTransaction(txnId) {
    await this.ensureReady();
    const txn = this.transactions.find((t) => t.id === Number(txnId));
    if (!txn) throw new Error("Transaction not found");
    if (txn.status === "COMMITTED") return { transaction: txn };

    if (txn.status !== "DB_ACCESS") {
      throw new Error("Execute this transaction before committing");
    }
    if (txn.targetRecordId) {
      const row=this.records.find(r=>r.id===txn.targetRecordId);
      if(!row || (txn.expectedVersion!=null && txn.expectedVersion!==row.version))
        return this.rollbackTransaction(txn.id,'Record changed. Retry the transaction.');
      if(txn.operation!=='READ' && row.balanceValue+Number(txn.deltaValue)<0)
        return this.rollbackTransaction(txn.id,'Negative balance');
      this.command={kind:'commit',txn:txn.id,record:row.id,version:row.version};
    }

    const now = new Date();
    const execMs = txn.startTime
      ? Math.max(15, now.getTime() - new Date(txn.startTime).getTime())
      : 120;
    await this.updateTransactionState(txn, "COMMITTED", 7, {
      startTime: txn.startTime || now.toISOString(),
      completionTime: now.toISOString(),
      executionMs: execMs,
      errorMessage: null,
    });

    await this.logTransactionAcid(
      txn.id,
      "DURABILITY",
      "COMMIT",
      `PostgreSQL COMMIT succeeded for ${txn.txnCode}. Changes persisted permanently.`,
    );
    await this.releaseTransactionLocksAndMemory(txn);

    this.addActivity(
      "TRANSACTION",
      `${txn.txnCode} COMMITTED in PostgreSQL (${execMs} ms) & resources released.`,
    );

    return { transaction: txn };
  }

  async rollbackTransaction(txnId, reason = "User requested rollback") {
    await this.ensureReady();
    const txn = this.transactions.find((t) => t.id === Number(txnId));
    if (!txn) throw new Error("Transaction not found");

    if (txn.status === "COMMITTED") {
      throw new Error("Cannot roll back a committed transaction");
    }
    if (txn.status === "ROLLED_BACK") return { transaction: txn };

    const now = new Date();
    const execMs = txn.startTime
      ? Math.max(10, now.getTime() - new Date(txn.startTime).getTime())
      : 80;
    await this.updateTransactionState(txn, "ROLLED_BACK", 7, {
      startTime: txn.startTime || now.toISOString(),
      completionTime: now.toISOString(),
      executionMs: execMs,
      errorMessage: reason,
    });

    await this.logTransactionAcid(
      txn.id,
      "ATOMICITY",
      "ROLLBACK",
      `Pending change discarded for ${txn.txnCode}: ${reason}.`,
    );
    await this.releaseTransactionLocksAndMemory(txn);

    this.addActivity(
      "TRANSACTION",
      `${txn.txnCode} ROLLED BACK (${reason}) & locks released.`,
    );

    return { transaction: txn };
  }

  async releaseTransactionLocksAndMemory(txn) {
    const { released, promoted } = this.lockManager.releaseTransactionLocks(
      txn.id,
    );
    

    for (const promo of promoted) {
      
      const promoTxn = this.transactions.find((t) =>
        t.id === promo.transactionId
      );
      if (promoTxn && promoTxn.status === "WAITING_LOCK") {
        await this.updateTransactionState(promoTxn, "ALLOCATED", 3, {
          errorMessage: null,
        });
        if (promoTxn.processId) {
          const waitingProc = this.processes.find((p) =>
            p.id === promoTxn.processId
          );
          if (waitingProc && waitingProc.status === "Blocked") {
            waitingProc.status = "Ready";
            waitingProc.waitingReason = null;
            
            await this.logProcessTransition(
              waitingProc.id,
              "Blocked",
              "Ready",
              `Lock granted to ${promoTxn.txnCode}; process unblocked.`,
            );
          }
        }
        this.addActivity(
          "LOCK",
          `Promoted waiting ${promo.lockType}-Lock on ${promo.recordKey} to ${promo.txnCode}.`,
        );
      }
    }

    if (txn.processId) {
      const proc = this.processes.find((p) => p.id === txn.processId);
      if (proc && txn.status === "ROLLED_BACK" && proc.status !== "Completed") {
        proc.status = "Terminated";
        proc.waitingReason = "Associated transaction rolled back";
        
        await this.logProcessTransition(
          proc.id,
          proc.status,
          "Terminated",
          `Process ${proc.pidCode} terminated due to transaction rollback.`,
        );
      }
      await this.deallocateMemoryForProcess(txn.processId);
    }
  }

  async getTransactionLogs(id=null){
    return this.transactionEvents.filter(e=>!id||e.transaction_id===Number(id)).slice(0,100);
  }

  // ==================== LOCK MANAGEMENT ====================

  async acquireLock({ recordId, transactionId, lockType }) {
    await this.ensureReady();
    const rec = this.records.find((r) => r.id === Number(recordId));
    const txn = this.transactions.find((t) => t.id === Number(transactionId));
    if (!rec) throw new Error("Database record not found");
    if (!txn) throw new Error("Transaction not found");

    const outcome = this.lockManager.acquireLock({
      recordId: rec.id,
      recordKey: rec.recordKey,
      transactionId: txn.id,
      txnCode: txn.txnCode,
      lockType,
    });

    

    if (outcome.granted) {
      this.addActivity(
        "LOCK",
        `${txn.txnCode} acquired ${outcome.lock.lockType}-Lock on ${rec.recordKey}.`,
      );
    } else {
      await this.updateTransactionState(txn, "WAITING_LOCK", 4, {
        errorMessage:
          `Waiting for ${outcome.lock.lockType}-Lock on ${rec.recordKey}`,
      });
      this.addActivity(
        "LOCK",
        `CONFLICT: ${txn.txnCode} waiting for ${outcome.lock.lockType}-Lock on ${rec.recordKey} (held by ${
          outcome.waitingFor.map((w) => w.txnCode).join(", ")
        }).`,
      );
    }

    return outcome;
  }

  async releaseLock({ lockId, transactionId }) {
    await this.ensureReady();
    if (transactionId) {
      const txn = this.transactions.find((t) => t.id === Number(transactionId));
      if (!txn) throw new Error("Transaction not found");
      await this.releaseTransactionLocksAndMemory(txn);
      return { locks: this.lockManager.getActiveLocks() };
    }

    const { released, promoted } = this.lockManager.releaseLockById(lockId);
    if (released) {
      
      this.addActivity(
        "LOCK",
        `${released.txnCode} released ${released.lockType}-Lock on ${released.recordKey}.`,
      );
    }

    for (const promo of promoted) {
      
      const promoTxn = this.transactions.find((t) =>
        t.id === promo.transactionId
      );
      if (promoTxn && promoTxn.status === "WAITING_LOCK") {
        await this.updateTransactionState(promoTxn, "ALLOCATED", 3, {
          errorMessage: null,
        });
      }
      this.addActivity(
        "LOCK",
        `Waiting ${promo.txnCode} granted ${promo.lockType}-Lock on ${promo.recordKey}.`,
      );
    }

    return { released, promoted, locks: this.lockManager.getActiveLocks() };
  }

  // ==================== DEADLOCK DETECTION & RESOLUTION ====================

  async detectDeadlocks(persist = true) {
    await this.ensureReady();
    const activeLocks = this.lockManager.getActiveLocks();
    const analysis = detectDeadlock(activeLocks, this.transactions);

    if (analysis.hasDeadlock && persist) {
      const sig = analysis.cycles.map((c) => c.map((n) => n.txnCode).join("->"))
        .join(" | ");
      const alreadyOpen = this.deadlocks.find((d) =>
        d.status === "DETECTED" && d.involvedTransactions === sig
      );
      if (!alreadyOpen) {
        
        const dlEntry = {
          id: this.localId++,
          cycle: analysis.cycles,
          involvedTransactions: sig,
          victimTransactionId: analysis.suggestedVictim?.txnId || null,
          resolutionAction: null,
          status: "DETECTED",
          detectedAt: new Date().toISOString(),
          resolvedAt: null,
        };
        this.deadlocks.unshift(dlEntry);
        this.addActivity(
          "DEADLOCK",
          `DEADLOCK DETECTED: Cycle ${sig}. Suggested victim: ${analysis.suggestedVictim?.txnCode}.`,
        );
      }
    }

    return {
      ...analysis,
      history: this.deadlocks,
    };
  }

  async resolveDeadlock(victimTxnId) {
    await this.ensureReady();
    const victimId = Number(victimTxnId);
    const victim = this.transactions.find((t) => t.id === victimId);
    if (!victim) throw new Error("Victim transaction not found");

    await this.rollbackTransaction(
      victimId,
      "Rolled back as deadlock victim to break wait-for cycle",
    );

    

    for (const d of this.deadlocks) {
      if (d.status === "DETECTED") {
        d.status = "RESOLVED";
        d.victimTransactionId = victimId;
        d.resolutionAction = `Rolled back ${victim.txnCode} and released locks`;
        d.resolvedAt = new Date().toISOString();
      }
    }

    this.addActivity(
      "DEADLOCK",
      `Deadlock resolved by rolling back ${victim.txnCode}; waiting transactions resumed.`,
    );
    return this.detectDeadlocks(false);
  }

  // ==================== UNIFIED OS-DB SIMULATION LOOP ====================

  async startSimulation() {
    await this.ensureReady();
    
    // Move any New processes with arrival <= tick to Ready
    for (const p of this.processes) {
      if (p.status === "New" && p.arrivalTime <= this.tickCount) {
        p.status = "Ready";
        
        await this.logProcessTransition(
          p.id,
          "New",
          "Ready",
          `Simulation started; ${p.pidCode} entered Ready Queue.`,
        );
      }
    }

    if (!this.processes.length) {
      throw new Error("Add a process or load a scenario first");
    }
    this.status = "RUNNING";
    {
      
    }

    this.startTimer();
    this.addActivity(
      "SIMULATION",
      `Simulation started (${this.cpuAlgorithm}, ${this.memoryStrategy}).`,
    );
    return this.getFullStatus();
  }

  async pauseSimulation() {
    this.stopTimer();
    this.status = "PAUSED";

    this.addActivity("SIMULATION", "Simulation paused.");
    return this.getFullStatus();
  }

  async resumeSimulation() {
    if (this.status === "COMPLETED") {
      return this.getFullStatus();
    }
    if (!this.processes.length) {
      throw new Error("Add a process or load a scenario first");
    }
    this.status = "RUNNING";

    this.startTimer();
    this.addActivity("SIMULATION", "Simulation resumed.");
    return this.getFullStatus();
  }

  async resetSimulation() {
    this.stopTimer();
    await this.ensureReady();

    this.allocations=[];
    this.transactionEvents=[];
    this.processEvents=[];
    this.command={kind:'reset'};
    this.status = "IDLE";
    this.tickCount = 0;
    this.currentRunningPid = null;
    this.rrQuantumRemaining = 0;
    this.processes = [];
    this.transactions = [];
    this.deadlocks = [];
    this.activityLogs = [];
    this.cpuHistory = [];
    this.memoryHistory = [];
    this.ganttTimeline = [];
    this.lastCpuResult = null;
    this.nextPidSeq = 1;
    this.nextTxnSeq = 1;
    this.lockManager.reset();

    this.memoryBlocks = createDefaultBlocks(this.totalMemory);
    await this.persistMemoryBlocks();
    this.addActivity("SIMULATION", "Simulation reset cleanly.");
    return this.getFullStatus();
  }

  startTimer() {
    this.nextTickAt = Date.now() + this.tickIntervalMs;
  }
  stopTimer() {
    this.nextTickAt = 0;
  }

  async selectNextProcess() {
    const readyProcs = this.processes.filter((p) => p.status === "Ready");
    const runningProc = this.processes.find((p) =>
      p.id === this.currentRunningPid && p.status === "Running"
    );

    if (
      this.cpuAlgorithm === "FCFS" || this.cpuAlgorithm === "SJF" ||
      this.cpuAlgorithm === "PRIORITY"
    ) {
      if (runningProc && runningProc.remainingTime > 0) return runningProc;
      if (readyProcs.length === 0) return null;

      if (this.cpuAlgorithm === "FCFS") {
        return [...readyProcs].sort((a, b) =>
          a.arrivalTime - b.arrivalTime || a.id - b.id
        )[0];
      }
      if (this.cpuAlgorithm === "SJF") {
        return [...readyProcs].sort((a, b) =>
          a.burstTime - b.burstTime || a.arrivalTime - b.arrivalTime ||
          a.id - b.id
        )[0];
      }
      return [...readyProcs].sort((a, b) =>
        a.priority - b.priority || a.arrivalTime - b.arrivalTime || a.id - b.id
      )[0];
    }

    if (this.cpuAlgorithm === "SRTF") {
      const poolList = [...readyProcs];
      if (runningProc && runningProc.remainingTime > 0) {
        poolList.push(runningProc);
      }
      if (poolList.length === 0) return null;
      return poolList.sort((a, b) =>
        a.remainingTime - b.remainingTime || a.arrivalTime - b.arrivalTime ||
        a.id - b.id
      )[0];
    }

    // Round Robin
    if (
      runningProc && runningProc.remainingTime > 0 &&
      this.rrQuantumRemaining > 0
    ) {
      return runningProc;
    }
    if (
      runningProc && runningProc.remainingTime > 0 &&
      this.rrQuantumRemaining <= 0 && readyProcs.length > 0
    ) {
      // Preempt running process back to Ready
      runningProc.status = "Ready";
      
      this.currentRunningPid = null;
      const ordered = [...readyProcs].sort((a, b) =>
        a.arrivalTime - b.arrivalTime || a.id - b.id
      );
      return ordered[0];
    }
    if (runningProc && runningProc.remainingTime > 0) {
      this.rrQuantumRemaining = this.timeQuantum;
      return runningProc;
    }
    if (readyProcs.length === 0) return null;
    return [...readyProcs].sort((a, b) =>
      a.arrivalTime - b.arrivalTime || a.id - b.id
    )[0];
  }

  async step() {
    await this.ensureReady();

    // 1. Admit newly arrived processes
    for (const p of this.processes) {
      if (p.status === "New" && p.arrivalTime <= this.tickCount) {
        p.status = "Ready";
        
        await this.logProcessTransition(
          p.id,
          "New",
          "Ready",
          `Arrived at tick ${this.tickCount}.`,
        );
      }
    }

    // 2. Retry processes waiting for memory
    await this.retryWaitingMemoryProcesses();

    // 3. Pick process via CPU Scheduler
    const chosen = await this.selectNextProcess();
    let cpuActiveThisTick = false;

    if (chosen) {
      // If preempting another Running process (e.g. SRTF)
      if (this.currentRunningPid && this.currentRunningPid !== chosen.id) {
        const prevProc = this.processes.find((p) =>
          p.id === this.currentRunningPid
        );
        if (prevProc && prevProc.status === "Running") {
          prevProc.status = "Ready";
          
          await this.logProcessTransition(
            prevProc.id,
            "Running",
            "Ready",
            `Preempted at tick ${this.tickCount}.`,
          );
        }
      }

      // 4. Request Memory before running
      const memOutcome = await this.allocateMemoryForProcess(
        chosen.id,
        chosen.memoryRequirement,
      );
      if (!memOutcome.success) {
        const prevStatus = chosen.status;
        chosen.status = "Waiting";
        chosen.waitingReason = memOutcome.message;
        if (this.currentRunningPid === chosen.id) this.currentRunningPid = null;
        
        await this.logProcessTransition(
          chosen.id,
          prevStatus,
          "Waiting",
          memOutcome.message,
        );
      } else {
        // 5. Find or create associated Transaction & request DB Lock
        let txn = this.transactions.find((t) =>
          t.processId === chosen.id &&
          !["COMMITTED", "ROLLED_BACK", "FAILED"].includes(t.status)
        );
        if (!txn) {
          txn = await this.createTransaction({
            processId: chosen.id,
            txnType: `${chosen.dbOperation}_TXN`,
            targetRecordId: chosen.targetRecordId,
            operation: chosen.dbOperation,
          });
        }

        if (txn.status === "CREATED" || txn.status === "RESOURCE_REQUESTED") {
          await this.updateTransactionState(txn, "ALLOCATED", 3, {
            startTime: txn.startTime || new Date().toISOString(),
            errorMessage: null,
          });
        }

        let lockBlocked = false;
        if (txn.targetRecordId) {
          const lockType = txn.operation === "READ" ? "S" : "X";
          const lockOutcome = await this.acquireLock({
            recordId: txn.targetRecordId,
            transactionId: txn.id,
            lockType,
          });
          if (!lockOutcome.granted) {
            lockBlocked = true;
            const prevStatus = chosen.status;
            chosen.status = "Blocked";
            chosen.waitingReason =
              `Waiting for ${lockType}-Lock on ${txn.targetRecordKey}`;
            if (this.currentRunningPid === chosen.id) {
              this.currentRunningPid = null;
            }
            
            await this.logProcessTransition(
              chosen.id,
              prevStatus,
              "Blocked",
              chosen.waitingReason,
            );
          }
        }

        if (!lockBlocked) {
          // 6. Dispatch to CPU & execute 1 tick
          if (chosen.status !== "Running") {
            const prevStatus = chosen.status;
            chosen.status = "Running";
            chosen.waitingReason = null;
            if (chosen.startTime === null) {
              chosen.startTime = this.tickCount;
              chosen.responseTime = this.tickCount - chosen.arrivalTime;
            }
            this.currentRunningPid = chosen.id;
            if (this.cpuAlgorithm === "RR") {
              this.rrQuantumRemaining = this.timeQuantum;
            }
            
            await this.logProcessTransition(
              chosen.id,
              prevStatus,
              "Running",
              `Dispatched to CPU at tick ${this.tickCount}.`,
            );
          }

          await this.updateTransactionState(txn, "EXECUTING", 4);
          chosen.remainingTime = Math.max(0, chosen.remainingTime - 1);
          if (this.cpuAlgorithm === "RR") {
            this.rrQuantumRemaining = Math.max(0, this.rrQuantumRemaining - 1);
          }
          cpuActiveThisTick = true;

          this.ganttTimeline.push({
            tick: this.tickCount,
            pidCode: chosen.pidCode,
            name: chosen.name,
            start: this.tickCount,
            end: this.tickCount + 1,
            isIdle: false,
          });

          // 7. On final burst unit -> execute PostgreSQL DB access + COMMIT + Release Locks & Memory
          if (chosen.remainingTime === 0) {
            await this.updateTransactionState(txn, "DB_ACCESS", 5);
            await this.commitTransaction(txn.id);

            if (txn.status === "ROLLED_BACK") {
              this.currentRunningPid = null;
              
            } else {
              const completionTime = this.tickCount + 1;
              chosen.completionTime = completionTime;
              chosen.turnaroundTime = completionTime - chosen.arrivalTime;
              chosen.waitingTime = Math.max(
                0,
                chosen.turnaroundTime - chosen.burstTime,
              );
              chosen.status = "Completed";
              this.currentRunningPid = null;

              
              await this.logProcessTransition(
                chosen.id,
                "Running",
                "Completed",
                `Completed at tick ${completionTime}; resources released.`,
              );
              this.addActivity(
                "PROCESS",
                `${chosen.pidCode} completed (TAT: ${chosen.turnaroundTime}, Wait: ${chosen.waitingTime}).`,
              );
            }
          } else {
            
          }
        }
      }
    }

    if (!cpuActiveThisTick) {
      this.ganttTimeline.push({
        tick: this.tickCount,
        pidCode: "IDLE",
        name: "CPU Idle",
        start: this.tickCount,
        end: this.tickCount + 1,
        isIdle: true,
      });
    }

    // 8. Check deadlocks
    const dlResult = await this.detectDeadlocks(true);
    if (dlResult.hasDeadlock && this.status === "RUNNING") {
      // Pause automatic tick loop so user can inspect and resolve deadlock
      this.stopTimer();
      this.status = "PAUSED";
      this.addActivity(
        "DEADLOCK",
        "Simulation paused automatically because a deadlock cycle was detected.",
      );
    }

    // 9. Record time-series telemetry for Dashboard charts
    this.tickCount += 1;
    if (this.ganttTimeline.length > 2000) this.ganttTimeline.shift();
    const memStats = computeMemoryStats(this.memoryBlocks);
    const activeTicks = this.ganttTimeline.filter((g) => !g.isIdle).length;
    const cpuUtil = Number(
      ((activeTicks / Math.max(1, this.ganttTimeline.length)) * 100).toFixed(1),
    );

    this.cpuHistory.push({
      tick: `T${this.tickCount}`,
      utilization: cpuActiveThisTick ? 100 : 0,
      avgUtilization: cpuUtil,
    });
    if (this.cpuHistory.length > 30) this.cpuHistory.shift();

    this.memoryHistory.push({
      tick: `T${this.tickCount}`,
      utilization: memStats.utilizationPercent,
      allocated: memStats.allocatedMemory,
      free: memStats.freeMemory,
    });
    if (this.memoryHistory.length > 30) this.memoryHistory.shift();

    // Check if all processes are done
    const allFinished = this.processes.length > 0 &&
      this.processes.every((p) =>
        p.status === "Completed" || p.status === "Terminated"
      );

    if (allFinished && this.status === "RUNNING") {
      this.stopTimer();
      this.status = "COMPLETED";

      this.addActivity(
        "SIMULATION",
        `All ${this.processes.length} processes finished at tick ${this.tickCount}.`,
      );
    }

    return this.getFullStatus();
  }

  // ==================== RECORDS & SETTINGS ====================

  async createRecord({recordKey,recordName,balanceValue,dataPayload}){
    this.command={kind:'create',key:recordKey.trim(),name:recordName.trim(),balance:Number(balanceValue||0),payload:dataPayload||''};
    this.addActivity('DATABASE','Created record '+recordKey);
  }
  async updateRecord(id,{recordName,balanceValue,dataPayload}){
    const row=this.records.find(r=>r.id===Number(id));
    if(!row)throw Error('Record not found');
    this.command={kind:'edit',record:row.id,version:row.version,name:recordName.trim(),balance:Number(balanceValue),payload:dataPayload||''};
    this.addActivity('DATABASE','Updated record '+row.recordKey);
  }

  async updateSettings(settings) {
    await this.ensureReady();
    if (settings.cpuAlgorithm) {
      this.cpuAlgorithm = settings.cpuAlgorithm.toUpperCase();
    }
    if (settings.timeQuantum) {
      this.timeQuantum = Math.max(1, Number(settings.timeQuantum));
    }
    if (settings.memoryStrategy) {
      this.memoryStrategy = settings.memoryStrategy.toUpperCase();
    }
    if (settings.tickIntervalMs) {
      this.tickIntervalMs = Math.max(
        250,
        Math.min(5000, Number(settings.tickIntervalMs)),
      );
      if (this.status === "RUNNING") {
        this.startTimer();
      }
    }
    if (
      settings.totalMemory && Number(settings.totalMemory) !== this.totalMemory
    ) {
      await this.configureMemory({
        totalMemory: Number(settings.totalMemory),
        strategy: this.memoryStrategy,
      });
    }
    this.addActivity(
      "SETTINGS",
      `Updated configuration (${this.cpuAlgorithm}, ${this.memoryStrategy}, Quantum=${this.timeQuantum}).`,
    );
    return this.getFullStatus();
  }

  // ==================== STATUS & REPORTS ====================

  getDashboardMetrics() {
    const totalProcesses = this.processes.length;
    const runningProcesses =
      this.processes.filter((p) => p.status === "Running").length;
    const waitingProcesses =
      this.processes.filter((p) =>
        p.status === "Waiting" || p.status === "Blocked" || p.status === "Ready"
      ).length;
    const completedProcesses =
      this.processes.filter((p) => p.status === "Completed").length;

    const activeTicks = this.ganttTimeline.filter((g) => !g.isIdle).length;
    const cpuUtilization = this.ganttTimeline.length > 0
      ? Number(((activeTicks / this.ganttTimeline.length) * 100).toFixed(1))
      : (runningProcesses > 0 ? 100 : 0);

    const memStats = computeMemoryStats(this.memoryBlocks);

    const activeTransactions =
      this.transactions.filter((t) =>
        !["COMMITTED", "ROLLED_BACK", "FAILED"].includes(t.status)
      ).length;
    const committedTransactions =
      this.transactions.filter((t) => t.status === "COMMITTED").length;
    const rolledBackTransactions =
      this.transactions.filter((t) => t.status === "ROLLED_BACK").length;
    const activeLocks =
      this.lockManager.getActiveLocks().filter((l) => l.status === "GRANTED")
        .length;

    return {
      totalProcesses,
      runningProcesses,
      waitingProcesses,
      completedProcesses,
      cpuUtilization,
      memoryUtilization: memStats.utilizationPercent,
      activeTransactions,
      committedTransactions,
      rolledBackTransactions,
      activeLocks,
    };
  }

  getReportsSummary() {
    const metrics = this.getDashboardMetrics();
    const completedProcs = this.processes.filter((p) =>
      p.status === "Completed"
    );
    const avgWaitingTime = completedProcs.length > 0
      ? Number(
        (completedProcs.reduce((s, p) => s + (p.waitingTime || 0), 0) /
          completedProcs.length).toFixed(2),
      )
      : (this.lastCpuResult?.summary.avgWaitingTime || 0);
    const avgTurnaroundTime = completedProcs.length > 0
      ? Number(
        (completedProcs.reduce((s, p) => s + (p.turnaroundTime || 0), 0) /
          completedProcs.length).toFixed(2),
      )
      : (this.lastCpuResult?.summary.avgTurnaroundTime || 0);

    const finishedTxns = this.transactions.filter((t) =>
      ["COMMITTED", "ROLLED_BACK", "FAILED"].includes(t.status)
    );
    const successCount =
      finishedTxns.filter((t) => t.status === "COMMITTED").length;
    const failCount =
      finishedTxns.filter((t) =>
        t.status === "ROLLED_BACK" || t.status === "FAILED"
      ).length;

    const transactionSuccessRate = finishedTxns.length > 0
      ? Number(((successCount / finishedTxns.length) * 100).toFixed(1))
      : 0;
    const transactionFailureRate = finishedTxns.length > 0
      ? Number(((failCount / finishedTxns.length) * 100).toFixed(1))
      : 0;

    const timedTxns = finishedTxns.filter((t) => Number(t.executionMs) > 0);
    const avgTransactionExecutionMs = timedTxns.length > 0
      ? Number(
        (timedTxns.reduce((s, t) => s + t.executionMs, 0) / timedTxns.length)
          .toFixed(1),
      )
      : 0;

    return {
      ...metrics,
      avgWaitingTime,
      avgTurnaroundTime,
      transactionSuccessRate,
      transactionFailureRate,
      rollbackCount: metrics.rolledBackTransactions,
      deadlockCount: this.deadlocks.length,
      avgTransactionExecutionMs,
    };
  }

  getFullStatus() {
    const deadlockSnapshot = detectDeadlock(
      this.lockManager.getActiveLocks(),
      this.transactions,
    );
    return {
      session: {
        id: this.sessionId,
        status: this.status,
        cpuAlgorithm: this.cpuAlgorithm,
        timeQuantum: this.timeQuantum,
        memoryStrategy: this.memoryStrategy,
        totalMemory: this.totalMemory,
        tickIntervalMs: this.tickIntervalMs,
        tickCount: this.tickCount,
      },
      metrics: this.getDashboardMetrics(),
      processes: this.processes,
      memory: this.getMemoryStatus(),
      transactions: this.transactions,
      locks: this.lockManager.getActiveLocks(),
      records: this.records,
      deadlock: {
        ...deadlockSnapshot,
        history: this.deadlocks,
      },
      cpuHistory: this.cpuHistory,
      memoryHistory: this.memoryHistory,
      ganttTimeline: this.ganttTimeline,
      activityLogs: this.activityLogs,
      lastCpuResult: this.lastCpuResult,
    };
  }
}
