/**
 * Deadlock Detection Engine
 * Builds Resource Allocation Graph (RAG) and Wait-For Graph (WFG) and detects cycles via DFS.
 */

function buildGraphs(activeLocks, transactions = []) {
  const txnMap = new Map();
  for (const t of transactions) {
    txnMap.set(t.id, t);
  }

  const transactionNodes = new Map();
  const resourceNodes = new Map();
  const allocationEdges = []; // Resource -> Transaction
  const requestEdges = []; // Transaction -> Resource
  const waitForEdges = new Map(); // txnId -> Set<holderTxnId>

  const ensureTxnNode = (txnId, txnCode) => {
    if (!transactionNodes.has(txnId)) {
      const info = txnMap.get(txnId);
      transactionNodes.set(txnId, {
        id: `T-${txnId}`,
        txnId,
        label: txnCode || info?.txnCode || `T${txnId}`,
        processId: info?.processId || null,
        status: info?.status || "ACTIVE",
        type: "TRANSACTION",
      });
    }
  };

  const ensureResourceNode = (recordId, recordKey) => {
    if (!resourceNodes.has(recordId)) {
      resourceNodes.set(recordId, {
        id: `R-${recordId}`,
        recordId,
        label: recordKey || `REC-${recordId}`,
        type: "RESOURCE",
      });
    }
  };

  // Group granted locks by recordId
  const grantedByRecord = new Map();
  for (const lock of activeLocks) {
    ensureTxnNode(lock.transactionId, lock.txnCode);
    ensureResourceNode(lock.recordId, lock.recordKey);

    if (lock.status === "GRANTED") {
      if (!grantedByRecord.has(lock.recordId)) {
        grantedByRecord.set(lock.recordId, []);
      }
      grantedByRecord.get(lock.recordId).push(lock);

      allocationEdges.push({
        from: `R-${lock.recordId}`,
        to: `T-${lock.transactionId}`,
        lockType: lock.lockType,
        recordKey: lock.recordKey,
        txnCode: lock.txnCode,
      });
    }
  }

  // Request edges + Wait-For edges
  for (const lock of activeLocks) {
    if (lock.status !== "WAITING") continue;

    requestEdges.push({
      from: `T-${lock.transactionId}`,
      to: `R-${lock.recordId}`,
      lockType: lock.lockType,
      recordKey: lock.recordKey,
      txnCode: lock.txnCode,
    });

    const holders = grantedByRecord.get(lock.recordId) || [];
    for (const holder of holders) {
      if (holder.transactionId === lock.transactionId) continue;
      if (!waitForEdges.has(lock.transactionId)) {
        waitForEdges.set(lock.transactionId, new Set());
      }
      waitForEdges.get(lock.transactionId).add(holder.transactionId);
    }
  }

  return {
    rag: {
      transactions: Array.from(transactionNodes.values()),
      resources: Array.from(resourceNodes.values()),
      allocationEdges,
      requestEdges,
    },
    waitForEdges,
    transactionNodes,
  };
}

function detectDeadlock(activeLocks, transactions = []) {
  const { rag, waitForEdges, transactionNodes } = buildGraphs(
    activeLocks,
    transactions,
  );

  const visited = new Set();
  const recStack = new Set();
  const path = [];
  const rawCycles = [];
  const seenSignatures = new Set();

  function dfs(nodeId) {
    visited.add(nodeId);
    recStack.add(nodeId);
    path.push(nodeId);

    const neighbors = waitForEdges.get(nodeId) || new Set();
    for (const nextId of neighbors) {
      if (!visited.has(nextId)) {
        dfs(nextId);
      } else if (recStack.has(nextId)) {
        const cycleStart = path.indexOf(nextId);
        const cycle = path.slice(cycleStart);
        // Canonicalize cycle rotation to deduplicate
        const minVal = Math.min(...cycle);
        const minIdx = cycle.indexOf(minVal);
        const rotated = [...cycle.slice(minIdx), ...cycle.slice(0, minIdx)];
        const sig = rotated.join("->");
        if (!seenSignatures.has(sig)) {
          seenSignatures.add(sig);
          rawCycles.push([...rotated, rotated[0]]);
        }
      }
    }

    path.pop();
    recStack.delete(nodeId);
  }

  for (const txnId of waitForEdges.keys()) {
    if (!visited.has(txnId)) {
      dfs(txnId);
    }
  }

  const formattedCycles = rawCycles.map((cycleIds) =>
    cycleIds.map((id) => ({
      txnId: id,
      txnCode: transactionNodes.get(id)?.label || `T${id}`,
    }))
  );

  const involvedSet = new Set();
  for (const cycle of rawCycles) {
    for (const id of cycle) involvedSet.add(id);
  }
  const involvedTxnIds = Array.from(involvedSet);

  // Victim selection: pick the newest transaction (highest txnId) holding locks in the cycle to minimize lost work
  let suggestedVictim = null;
  if (involvedTxnIds.length > 0) {
    const victimId = Math.max(...involvedTxnIds);
    suggestedVictim = {
      txnId: victimId,
      txnCode: transactionNodes.get(victimId)?.label || `T${victimId}`,
      reason:
        "Youngest transaction in deadlock cycle (minimizes rollback work)",
    };
  }

  const waitForList = [];
  for (const [fromId, toSet] of waitForEdges.entries()) {
    for (const toId of toSet) {
      waitForList.push({
        fromTxnId: fromId,
        fromTxnCode: transactionNodes.get(fromId)?.label || `T${fromId}`,
        toTxnId: toId,
        toTxnCode: transactionNodes.get(toId)?.label || `T${toId}`,
      });
    }
  }

  return {
    hasDeadlock: formattedCycles.length > 0,
    cycles: formattedCycles,
    involvedTransactions: involvedTxnIds.map((id) => ({
      txnId: id,
      txnCode: transactionNodes.get(id)?.label || `T${id}`,
    })),
    suggestedVictim,
    waitForGraph: waitForList,
    rag,
  };
}

export { buildGraphs, detectDeadlock };
