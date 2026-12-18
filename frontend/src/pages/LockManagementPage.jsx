import React, { useState, useEffect } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function LockManagementPage() {
  const { simState, runAction, notify } = useSimulation();
  const [recordId, setRecordId] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [lockType, setLockType] = useState('S');

  useEffect(() => {
    if (!recordId && simState.records?.length > 0) setRecordId(String(simState.records[0].id));
    if (!transactionId && simState.transactions?.length > 0) setTransactionId(String(simState.transactions[0].id));
  }, [simState.records, simState.transactions, recordId, transactionId]);

  const handleAcquire = async (e) => {
    e.preventDefault();
    if (!recordId || !transactionId) {
      notify('Create a transaction and select a record first', 'error');
      return;
    }
    const res = await runAction(() =>
      api.acquireLock({
        recordId: Number(recordId),
        transactionId: Number(transactionId),
        lockType
      })
    );
    if (res.granted) {
      notify(`${lockType}-Lock GRANTED`, 'success');
    } else {
      notify(`Lock CONFLICT: Transaction added to waiting queue`, 'info');
    }
  };

  const locks = simState.locks || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
            <Lock className="w-5 h-5 text-sky-600" />
            Database Lock Manager
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage Shared (S-Lock) and Exclusive (X-Lock) concurrency locks, conflict prevention, and waiting queues.
          </p>
        </div>

        <button
          onClick={() => runAction(() => api.runScenario('lock-conflict'), 'Loaded Scenario 3: Lock Conflict')}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-sky-500"
        >
          Load Lock Conflict Demo
        </button>
      </div>

      {/* Acquire Lock Form + Compatibility Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleAcquire} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Request Database Lock</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Transaction</label>
              <select
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">Select Txn...</option>
                {(simState.transactions || []).map((t) => (
                  <option key={t.id} value={t.id}>{t.txnCode} ({t.status})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Database Record</label>
              <select
                value={recordId}
                onChange={(e) => setRecordId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {(simState.records || []).map((r) => (
                  <option key={r.id} value={r.id}>{r.recordKey} — {r.recordName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Lock Mode</label>
              <select
                value={lockType}
                onChange={(e) => setLockType(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="S">Shared Lock (S-Lock)</option>
                <option value="X">Exclusive Lock (X-Lock)</option>
              </select>
            </div>
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-xs font-semibold">
            Acquire Lock
          </button>
        </form>

        {/* Lock Compatibility Matrix */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">Lock Compatibility Matrix</h3>
          <table className="w-full text-xs border border-slate-200 dark:border-slate-800">
            <thead className="bg-slate-50 dark:bg-slate-800">
              <tr>
                <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">Held \ Requested</th>
                <th className="p-2.5 text-center border-b border-slate-200 dark:border-slate-700">Shared (S)</th>
                <th className="p-2.5 text-center border-b border-slate-200 dark:border-slate-700">Exclusive (X)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2.5 font-semibold border-b border-slate-100 dark:border-slate-800">Shared (S)</td>
                <td className="p-2.5 text-center text-emerald-600 font-semibold border-b border-slate-100 dark:border-slate-800">Compatible (Granted)</td>
                <td className="p-2.5 text-center text-rose-600 font-semibold border-b border-slate-100 dark:border-slate-800">Conflict (Wait)</td>
              </tr>
              <tr>
                <td className="p-2.5 font-semibold">Exclusive (X)</td>
                <td className="p-2.5 text-center text-rose-600 font-semibold">Conflict (Wait)</td>
                <td className="p-2.5 text-center text-rose-600 font-semibold">Conflict (Wait)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Visual Record Lock Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {(simState.records || []).map((rec) => {
          const granted = locks.filter((l) => l.recordId === rec.id && l.status === 'GRANTED');
          const waiting = locks.filter((l) => l.recordId === rec.id && l.status === 'WAITING');
          return (
            <div key={rec.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono font-bold text-sm text-navy-800 dark:text-sky-300">{rec.recordKey}</span>
                <span className="text-[11px] text-slate-500">Bal: {rec.balanceValue}</span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 mb-3">{rec.recordName}</div>

              <div className="space-y-2 text-xs">
                <div>
                  <span className="text-[11px] font-semibold uppercase text-slate-400">Granted Holders:</span>
                  {granted.length === 0 ? (
                    <span className="ml-2 text-emerald-600 font-medium">Unlocked</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {granted.map((l) => (
                        <span key={l.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-navy-50 dark:bg-slate-800 border border-sky-200 dark:border-sky-800 font-mono">
                          {l.txnCode} [{l.lockType}]
                          <button
                            onClick={() => runAction(() => api.releaseLock({ lockId: l.id }), `Released ${l.lockType}-Lock on ${rec.recordKey}`)}
                            className="text-rose-600 hover:text-rose-800 ml-1"
                            title="Release Lock"
                          >
                            <Unlock className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <span className="text-[11px] font-semibold uppercase text-slate-400">Waiting Queue:</span>
                  {waiting.length === 0 ? (
                    <span className="ml-2 text-slate-400">Empty</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {waiting.map((l) => (
                        <span key={l.id} className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-mono">
                          {l.txnCode} [{l.lockType}] (Waiting)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Lock Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Active Lock Table ({locks.length})</h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[11px]">
            <tr>
              <th className="px-4 py-2.5">Lock ID</th>
              <th className="px-4 py-2.5">Record</th>
              <th className="px-4 py-2.5">Owner Txn</th>
              <th className="px-4 py-2.5">Mode</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {locks.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No active locks held.</td></tr>
            ) : (
              locks.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-mono">#{l.id}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold">{l.recordKey}</td>
                  <td className="px-4 py-2.5 font-mono font-bold text-navy-800 dark:text-sky-300">{l.txnCode}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={l.lockType} label={l.lockType === 'S' ? 'Shared (S)' : 'Exclusive (X)'} /></td>
                  <td className="px-4 py-2.5"><StatusBadge status={l.status} /></td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() => runAction(() => api.releaseLock({ lockId: l.id }), 'Lock released')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs"
                    >
                      <Unlock className="w-3 h-3" /> Release
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

