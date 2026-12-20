import React, { useState } from 'react';
import { Plus, RefreshCw, Table2 } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';

export default function DatabaseRecordsPage() {
  const { simState, runAction, refreshState } = useSimulation();
  const [form, setForm] = useState({
    recordKey: '',
    recordName: '',
    balanceValue: 1000,
    dataPayload: ''
  });

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.recordKey.trim() || !form.recordName.trim()) return;
    await runAction(
      () =>
        api.createRecord({
          ...form,
          balanceValue: Number(form.balanceValue)
        }),
      `Inserted record ${form.recordKey} into PostgreSQL`
    );
    setForm({ recordKey: '', recordName: '', balanceValue: 1000, dataPayload: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
            <Table2 className="w-5 h-5 text-sky-600" />
            PostgreSQL Database Records
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live rows stored in PostgreSQL <code className="font-mono">database_records</code> table targeted by transactions and locks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
        <button
          onClick={refreshState}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh from PostgreSQL
        </button>
        <button
          onClick={() => {
            if (window.confirm('Clear the current simulation and restore the original balances of REC-A to REC-E? Custom records will be kept.')) {
              runAction(api.restoreDemo, 'Demo balances restored');
            }
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Restore Demo Data
        </button>
        </div>
      </div>

      {/* Add Record Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-medium mb-1">Record Key</label>
          <input
            type="text"
            required
            value={form.recordKey}
            onChange={(e) => setForm({ ...form, recordKey: e.target.value })}
            placeholder="REC-F"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Record Name</label>
          <input
            type="text"
            required
            value={form.recordName}
            onChange={(e) => setForm({ ...form, recordName: e.target.value })}
            placeholder="Settlement Account"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Initial Balance</label>
          <input
            type="number"
            value={form.balanceValue}
            onChange={(e) => setForm({ ...form, balanceValue: e.target.value })}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Payload / Notes</label>
          <input
            type="text"
            value={form.dataPayload}
            onChange={(e) => setForm({ ...form, dataPayload: e.target.value })}
            placeholder="Active account row"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" /> Add Record
        </button>
      </form>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[11px]">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Key</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Balance Value</th>
              <th className="px-4 py-3">Version</th>
              <th className="px-4 py-3">Payload / Last Writer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(simState.records || []).map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-mono">#{r.id}</td>
                <td className="px-4 py-3 font-mono font-bold text-navy-800 dark:text-sky-300">{r.recordKey}</td>
                <td className="px-4 py-3 font-medium">{r.recordName}</td>
                <td className="px-4 py-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {Number(r.balanceValue).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </td>
                <td className="px-4 py-3 font-mono">v{r.version}</td>
                <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{r.dataPayload}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

