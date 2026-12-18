import React, { useState, useEffect } from 'react';
import { CheckCircle2, Database, Play, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

const LIFECYCLE_STEPS = [
  '1. Created',
  '2. Resource Req',
  '3. CPU/RAM Alloc',
  '4. Execution',
  '5. DB Access',
  '6. Commit/Rollback',
  '7. Release'
];

const ACID_INFO = [
  { key: 'ATOMICITY', title: 'Atomicity', desc: 'All-or-nothing execution using an atomic PostgreSQL commit.' },
  { key: 'CONSISTENCY', title: 'Consistency', desc: 'Validates constraints (e.g., balance >= 0) before commit.' },
  { key: 'ISOLATION', title: 'Isolation', desc: 'S-Locks and X-Locks prevent dirty/conflicting concurrent writes.' },
  { key: 'DURABILITY', title: 'Durability', desc: 'Committed updates persist permanently in PostgreSQL tables.' }
];

export default function TransactionManagementPage() {
  const { simState, runAction, notify } = useSimulation();
  const [form, setForm] = useState({
    processId: '',
    txnType: 'LEDGER_TRANSFER',
    targetRecordId: '',
    operation: 'WRITE',
    deltaValue: 250
  });
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    if (!form.targetRecordId && simState.records?.length > 0) {
      setForm((prev) => ({ ...prev, targetRecordId: String(simState.records[0].id) }));
    }
  }, [simState.records, form.targetRecordId]);

  const loadLogs = async (txnId = null) => {
    try {
      const res = await api.getTransactionLogs(txnId);
      setLogs(res.logs || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadLogs();
  }, [simState.transactions?.length]);

  const handleCreate = async (e) => {
    e.preventDefault();
    await runAction(
      () =>
        api.createTransaction({
          ...form,
          processId: form.processId ? Number(form.processId) : null,
          targetRecordId: form.targetRecordId ? Number(form.targetRecordId) : null,
          deltaValue: Number(form.deltaValue)
        }),
      'Database transaction created'
    );
    loadLogs();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
          <Database className="w-5 h-5 text-sky-600" />
          Transaction Management (PostgreSQL ACID Engine)
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Execute stages a change. Commit applies it atomically in PostgreSQL. Rollback discards the staged change.
        </p>
      </div>

      {/* ACID Properties Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {ACID_INFO.map((item) => (
          <div key={item.key} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-navy-800 dark:text-sky-300">
              <ShieldCheck className="w-4 h-4 text-sky-600" />
              {item.title}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Create Transaction Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm"
      >
        <h2 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">Create New Transaction</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Associated Process</label>
            <select
              value={form.processId}
              onChange={(e) => setForm({ ...form, processId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Standalone (No PID)</option>
              {(simState.processes || []).map((p) => (
                <option key={p.id} value={p.id}>{p.pidCode} — {p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Transaction Type</label>
            <input
              type="text"
              value={form.txnType}
              onChange={(e) => setForm({ ...form, txnType: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Target DB Record</label>
            <select
              value={form.targetRecordId}
              onChange={(e) => setForm({ ...form, targetRecordId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {(simState.records || []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.recordKey} (Bal: {r.balanceValue})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Operation</label>
            <select
              value={form.operation}
              onChange={(e) => setForm({ ...form, operation: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="READ">READ (SELECT)</option>
              <option value="WRITE">WRITE (UPDATE +)</option>
              <option value="UPDATE">UPDATE (DELTA)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Balance Delta (+/-)</label>
            <input
              type="number"
              value={form.deltaValue}
              onChange={(e) => setForm({ ...form, deltaValue: e.target.value })}
              disabled={form.operation === 'READ'}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-50"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Create Txn
            </button>
          </div>
        </div>
      </form>

      {/* Transactions Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-navy-900 dark:text-white">
            Active &amp; Historical Transactions ({(simState.transactions || []).length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Txn ID</th>
                <th className="px-4 py-3">PID</th>
                <th className="px-4 py-3">Record</th>
                <th className="px-4 py-3">Operation</th>
                <th className="px-4 py-3">Lifecycle Progress</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">PostgreSQL Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(simState.transactions || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No transactions created yet.
                  </td>
                </tr>
              ) : (
                simState.transactions.map((txn) => {
                  const finished = ['COMMITTED', 'ROLLED_BACK', 'FAILED'].includes(txn.status);
                  return (
                    <tr key={txn.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-bold text-navy-800 dark:text-sky-300">{txn.txnCode}</td>
                      <td className="px-4 py-3 font-mono">{txn.pidCode || '—'}</td>
                      <td className="px-4 py-3 font-mono">{txn.targetRecordKey || 'N/A'}</td>
                      <td className="px-4 py-3">
                        <span className="font-mono font-semibold">{txn.operation}</span>
                        {txn.operation !== 'READ' && (
                          <span className="text-slate-500 ml-1">({txn.deltaValue >= 0 ? `+${txn.deltaValue}` : txn.deltaValue})</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {LIFECYCLE_STEPS.map((label, idx) => (
                            <span
                              key={label}
                              title={label}
                              className={`h-2 w-4 rounded-sm ${
                                idx + 1 <= txn.lifecycleStage
                                  ? txn.status === 'ROLLED_BACK'
                                    ? 'bg-rose-500'
                                    : 'bg-sky-600'
                                  : 'bg-slate-200 dark:bg-slate-700'
                              }`}
                            />
                          ))}
                          <span className="ml-1.5 text-[11px] text-slate-500">{txn.lifecycleStage}/7</span>
                        </div>
                        {txn.errorMessage && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">{txn.errorMessage}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={txn.status} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {!finished && (
                          <>
                            <button
                              onClick={async () => {
                                await runAction(() => api.executeTransaction(txn.id), `Executed ${txn.txnCode} (staged)`);
                                loadLogs();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300"
                            >
                              <Play className="w-3 h-3" /> Execute
                            </button>
                            <button
                              onClick={async () => {
                                await runAction(() => api.commitTransaction(txn.id));
                                loadLogs();
                              }}
                              disabled={txn.status !== "DB_ACCESS"} className="disabled:opacity-50 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Commit
                            </button>
                            <button
                              onClick={async () => {
                                await runAction(() => api.rollbackTransaction(txn.id), `${txn.txnCode} ROLLED BACK`);
                                loadLogs();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                            >
                              <RotateCcw className="w-3 h-3" /> Rollback
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction Execution & ACID Logs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">Transaction ACID Execution Logs</h3>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Execute a transaction to inspect transaction logs.</p>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 text-xs flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-navy-800 dark:text-sky-300">{log.txn_code}</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300">
                    {log.acid_property}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">{log.details}</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">{log.stage}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

