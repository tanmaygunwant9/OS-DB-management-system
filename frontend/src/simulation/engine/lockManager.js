/**
 * Database Lock Manager
 * Implements Shared (S) and Exclusive (X) locks with compatibility checking and waiting queues.
 */

function isCompatible(grantedLocksOnRecord, requestedType, transactionId) {
  const others = grantedLocksOnRecord.filter((l) =>
    l.transactionId !== transactionId
  );
  if (others.length === 0) return true;

  if (requestedType === "S") {
    // S-Lock is compatible only if all other holders hold S-Locks
    return others.every((l) => l.lockType === "S");
  }

  // X-Lock is incompatible with any other lock holder
  return false;
}

class LockManager {
  constructor() {
    this.nextId = 1;
    this.locks = []; // { id, recordId, recordKey, transactionId, txnCode, lockType: 'S'|'X', status: 'GRANTED'|'WAITING', requestedAt, grantedAt }
  }

  reset() {
    this.nextId = 1;
    this.locks = [];
  }

  loadFromRecords(lockList) {
    this.locks = lockList.map((l) => ({ ...l }));
    const maxId = this.locks.reduce((m, l) => Math.max(m, l.id || 0), 0);
    this.nextId = maxId + 1;
  }

  getActiveLocks() {
    return this.locks.filter((l) =>
      l.status === "GRANTED" || l.status === "WAITING"
    );
  }

  getGrantedLocksForRecord(recordId) {
    return this.locks.filter((l) =>
      l.recordId === recordId && l.status === "GRANTED"
    );
  }

  getWaitingLocksForRecord(recordId) {
    return this.locks.filter((l) =>
      l.recordId === recordId && l.status === "WAITING"
    );
  }

  acquireLock({ recordId, recordKey, transactionId, txnCode, lockType }) {
    const type = String(lockType || "S").toUpperCase();
    if (type !== "S" && type !== "X") {
      throw new Error(`Invalid lock type: ${lockType}. Must be S or X.`);
    }

    // Check if transaction already has an equal or stronger granted lock on this record
    const existingGranted = this.locks.find(
      (l) =>
        l.recordId === recordId && l.transactionId === transactionId &&
        l.status === "GRANTED",
    );
    if (existingGranted) {
      if (
        existingGranted.lockType === "X" || existingGranted.lockType === type
      ) {
        return {
          granted: true,
          lock: existingGranted,
          upgraded: false,
          alreadyHeld: true,
        };
      }
      // Lock upgrade S -> X
      const grantedOnRecord = this.getGrantedLocksForRecord(recordId);
      if (isCompatible(grantedOnRecord, "X", transactionId)) {
        existingGranted.lockType = "X";
        existingGranted.grantedAt = new Date().toISOString();
        return {
          granted: true,
          lock: existingGranted,
          upgraded: true,
          alreadyHeld: false,
        };
      }
    }

    // Avoid duplicate waiting entry
    const existingWaiting = this.locks.find(
      (l) =>
        l.recordId === recordId &&
        l.transactionId === transactionId &&
        l.status === "WAITING" &&
        l.lockType === type,
    );
    if (existingWaiting) {
      const holders = this.getGrantedLocksForRecord(recordId).filter((l) =>
        l.transactionId !== transactionId
      );
      return { granted: false, lock: existingWaiting, waitingFor: holders };
    }

    const grantedOnRecord = this.getGrantedLocksForRecord(recordId);
    const compatible = isCompatible(grantedOnRecord, type, transactionId);

    const newLock = {
      id: this.nextId++,
      recordId,
      recordKey: recordKey || `REC-${recordId}`,
      transactionId,
      txnCode: txnCode || `T${transactionId}`,
      lockType: type,
      status: compatible ? "GRANTED" : "WAITING",
      requestedAt: new Date().toISOString(),
      grantedAt: compatible ? new Date().toISOString() : null,
    };

    this.locks.push(newLock);

    if (compatible) {
      return {
        granted: true,
        lock: newLock,
        upgraded: false,
        alreadyHeld: false,
      };
    }

    const holders = grantedOnRecord.filter((l) =>
      l.transactionId !== transactionId
    );
    return {
      granted: false,
      lock: newLock,
      waitingFor: holders,
    };
  }

  releaseTransactionLocks(transactionId) {
    const released = [];
    const affectedRecords = new Set();

    this.locks = this.locks.filter((l) => {
      if (
        l.transactionId === transactionId &&
        (l.status === "GRANTED" || l.status === "WAITING")
      ) {
        released.push({
          ...l,
          status: "RELEASED",
          releasedAt: new Date().toISOString(),
        });
        affectedRecords.add(l.recordId);
        return false;
      }
      return true;
    });

    const promoted = this.promoteWaitingLocks(Array.from(affectedRecords));
    return { released, promoted };
  }

  releaseLockById(lockId) {
    const idx = this.locks.findIndex((l) => l.id === Number(lockId));
    if (idx === -1) return { released: null, promoted: [] };

    const [removed] = this.locks.splice(idx, 1);
    const promoted = this.promoteWaitingLocks([removed.recordId]);
    return {
      released: {
        ...removed,
        status: "RELEASED",
        releasedAt: new Date().toISOString(),
      },
      promoted,
    };
  }

  promoteWaitingLocks(recordIds) {
    const promoted = [];
    for (const recordId of recordIds) {
      const waitingQueue = this.getWaitingLocksForRecord(recordId);
      for (const waitLock of waitingQueue) {
        const grantedOnRecord = this.getGrantedLocksForRecord(recordId);
        if (
          isCompatible(
            grantedOnRecord,
            waitLock.lockType,
            waitLock.transactionId,
          )
        ) {
          // If transaction already has S lock and is upgrading to X, merge cleanly
          const existingS = grantedOnRecord.find((l) =>
            l.transactionId === waitLock.transactionId
          );
          if (existingS && waitLock.lockType === "X") {
            existingS.lockType = "X";
            existingS.grantedAt = new Date().toISOString();
            this.locks = this.locks.filter((l) => l.id !== waitLock.id);
            promoted.push(existingS);
          } else {
            waitLock.status = "GRANTED";
            waitLock.grantedAt = new Date().toISOString();
            promoted.push(waitLock);
          }
        } else if (waitLock.lockType === "X") {
          // Strict FIFO fairness: stop promoting behind an incompatible X request to avoid writer starvation
          break;
        }
      }
    }
    return promoted;
  }
}

export { isCompatible, LockManager };
