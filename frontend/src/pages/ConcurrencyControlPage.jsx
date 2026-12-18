import React from 'react';
import { CheckCircle2, GitCompare, Lock, Play, ShieldAlert } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function ConcurrencyControlPage() {
  const { simState, runAction } = useSimulation();

  const locks = simState.locks || [];
  const granted = locks.filter((l) => l.status === 'GRANTED');
  const waiting = locks.filter((l) => l.status === 'WAITING');

  const activeTxns = (simState.transactions || []).filter((t) =>
    ['RESOURCE_REQUESTED', 'ALLOCATED', 'EXECUTING', 'DB_ACCESS'].includes(t.status)
  );
  const waitingTxns = (simState.transactions || []).filter((t) => t.status === 'WAITING_LOCK');

  const conflicts = waiting.map((w) => ({
    waitingLock: w,
    holders: granted.filter((g) => g.recordId === w.recordId)
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
            <GitCompare className="w-5 h-5 text-sky-600" />
            Concurrency Control &amp; Serializability
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Demonstrates concurrent transactions, read/write lock conflicts, waiting queues, and Two-Phase Locking resolution.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => runAction(() => api.runConcurrencyScenario('shared-reads'), 'Two concurrent READs acquired compatible S-Locks')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-sky-500"
          >
            <Play className="w-3.5 h-3.5 text-emerald-600" />
            Demo: Concurrent Shared Reads
          </button>
          <button
            onClick={() => runAction(() => api.runConcurrencyScenario('read-write'), 'Simulated Read/Write Lock Conflict')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-navy-800 hover:bg-navy-700 text-white"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Demo: Read/Write Conflict
          </button>
        </div>
      </div>

      {/* Overview Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Active Transactions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">
            Active Concurrent Transactions ({activeTxns.length})
          </h3>
          <div className="space-y-2.5">
            {activeTxns.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No active executing transactions.</p>
            ) : (
              activeTxns.map((t) => (
                <div key={t.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-navy-800 dark:text-sky-300">{t.txnCode}</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="mt-1 text-slate-600 dark:text-slate-300">
                    {t.operation} on <span className="font-mono">{t.targetRecordKey}</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => runAction(() => api.commitTransaction(t.id), `${t.txnCode} committed; waiting queue promoted`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Commit &amp; Release
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Waiting Transactions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">
            Waiting Queue ({waitingTxns.length})
          </h3>
          <div className="space-y-2.5">
            {waitingTxns.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No transactions blocked on locks.</p>
            ) : (
              waitingTxns.map((t) => (
                <div key={t.id} className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-amber-900 dark:text-amber-300">{t.txnCode}</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="mt-1 text-amber-800 dark:text-amber-200">
                    {t.errorMessage || `Blocked on ${t.targetRecordKey}`}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Conflicts & Resolution */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3 flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-600" />
            Detected Lock Conflicts ({conflicts.length})
          </h3>
          <div className="space-y-2.5">
            {conflicts.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No read/write conflicts currently active.</p>
            ) : (
              conflicts.map(({ waitingLock, holders }) => (
                <div key={waitingLock.id} className="p-3 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs space-y-1.5">
                  <div className="font-semibold text-rose-800 dark:text-rose-300">
                    {waitingLock.txnCode} needs {waitingLock.lockType}-Lock on {waitingLock.recordKey}
                  </div>
                  <div className="text-slate-700 dark:text-slate-300">
                    Blocked by: {holders.map((h) => `${h.txnCode} (${h.lockType}-Lock)`).join(', ')}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Resolution: Commit or Rollback holder to serialize execution.
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Transaction Execution Sequence */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">
          Serializable Execution Sequence
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {(simState.transactions || []).length === 0 ? (
            <span className="text-xs text-slate-400">Run a concurrency scenario to view execution order.</span>
          ) : (
            simState.transactions.map((t, idx) => (
              <React.Fragment key={t.id}>
                <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                  <span className="font-mono font-bold text-navy-800 dark:text-sky-300">{t.txnCode}</span>
                  <span className="mx-1.5 text-slate-400">|</span>
                  <span>{t.operation} {t.targetRecordKey}</span>
                  <span className="ml-2"><StatusBadge status={t.status} /></span>
                </div>
                {idx < simState.transactions.length - 1 && <span className="text-slate-400 font-bold">→</span>}
              </React.Fragment>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

