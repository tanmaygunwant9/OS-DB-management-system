import React, { useState, useEffect } from 'react';
import { Eye, Layers, Play, Plus, Trash2, X } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function ProcessManagementPage() {
  const { simState, runAction, notify } = useSimulation();
  const [form, setForm] = useState({
    name: '',
    arrivalTime: 0,
    burstTime: 4,
    priority: 1,
    memoryRequirement: 128,
    dbOperation: 'READ',
    targetRecordId: '',
    autoReady: true
  });
  const [selectedProcess, setSelectedProcess] = useState(null);
  const [processLogs, setProcessLogs] = useState([]);

  useEffect(() => {
    if (!form.targetRecordId && simState.records?.length > 0) {
      setForm((prev) => ({ ...prev, targetRecordId: String(simState.records[0].id) }));
    }
  }, [simState.records, form.targetRecordId]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await runAction(
      () =>
        api.createProcess({
          ...form,
          arrivalTime: Number(form.arrivalTime),
          burstTime: Number(form.burstTime),
          priority: Number(form.priority),
          memoryRequirement: Number(form.memoryRequirement),
          targetRecordId: form.targetRecordId ? Number(form.targetRecordId) : null
        }),
      'Process created and linked to transaction engine'
    );
    setForm((prev) => ({ ...prev, name: '' }));
  };

  const viewDetails = async (proc) => {
    setSelectedProcess(proc);
    try {
      const res = await api.getProcessLogs(proc.id);
      setProcessLogs(res.logs || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
          <Layers className="w-5 h-5 text-sky-600" />
          Process Management
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Create OS processes with memory requirements and associated PostgreSQL database operations.
        </p>
      </div>

      {/* Create Process Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm"
      >
        <h2 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">Create New Process</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1">Process Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Ledger Settlement"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Arrival Time (Tick)</label>
            <input
              type="number"
              min={0}
              value={form.arrivalTime}
              onChange={(e) => setForm({ ...form, arrivalTime: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Burst Time (Ticks)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={form.burstTime}
              onChange={(e) => setForm({ ...form, burstTime: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Priority (1 = Highest)</label>
            <input
              type="number"
              min={1}
              max={20}
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Memory Requirement (MB)</label>
            <input
              type="number"
              min={16}
              step={16}
              value={form.memoryRequirement}
              onChange={(e) => setForm({ ...form, memoryRequirement: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Required DB Operation</label>
            <select
              value={form.dbOperation}
              onChange={(e) => setForm({ ...form, dbOperation: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="READ">READ (S-Lock)</option>
              <option value="WRITE">WRITE (X-Lock)</option>
              <option value="UPDATE">UPDATE (X-Lock)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Target Database Record</label>
            <select
              value={form.targetRecordId}
              onChange={(e) => setForm({ ...form, targetRecordId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {(simState.records || []).map((rec) => (
                <option key={rec.id} value={rec.id}>
                  {rec.recordKey} — {rec.recordName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-3">
            <label className="flex items-center gap-2 text-xs mb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoReady}
                onChange={(e) => setForm({ ...form, autoReady: e.target.checked })}
                className="rounded border-slate-300"
              />
              Enter Ready Queue
            </label>
            <button
              type="submit"
              className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Process
            </button>
          </div>
        </div>
      </form>

      {/* Process Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-navy-900 dark:text-white">
            Process Control Block (PCB) Table ({(simState.processes || []).length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">PID</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Arrival</th>
                <th className="px-4 py-3">Burst / Rem</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Memory</th>
                <th className="px-4 py-3">DB Operation</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(simState.processes || []).length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No processes created yet. Add one above or load a scenario from the top bar.
                  </td>
                </tr>
              ) : (
                simState.processes.map((proc) => (
                  <tr key={proc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-navy-800 dark:text-sky-300">{proc.pidCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-white">{proc.name}</div>
                      {proc.waitingReason && (
                        <div className="text-[11px] text-amber-600 dark:text-amber-400">{proc.waitingReason}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono">{proc.arrivalTime}</td>
                    <td className="px-4 py-3 font-mono">
                      {proc.burstTime} / <span className="font-semibold text-sky-600">{proc.remainingTime}</span>
                    </td>
                    <td className="px-4 py-3 font-mono">P{proc.priority}</td>
                    <td className="px-4 py-3 font-mono">{proc.memoryRequirement} MB</td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold">{proc.dbOperation}</span>{' '}
                      <span className="text-slate-500">({proc.targetRecordKey || 'N/A'})</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={proc.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      {['New', 'Waiting', 'Blocked'].includes(proc.status) && (
                        <button
                          onClick={() => runAction(() => api.startProcess(proc.id), `${proc.pidCode} moved to Ready`)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                          title="Move to Ready Queue"
                        >
                          <Play className="w-3 h-3" /> Ready
                        </button>
                      )}
                      <button
                        onClick={() => viewDetails(proc)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                        title="View State Transitions"
                      >
                        <Eye className="w-3 h-3" /> Details
                      </button>
                      <button
                        onClick={() => runAction(() => api.deleteProcess(proc.id), `Deleted ${proc.pidCode}`)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                        title="Delete Process"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Process Details & State Transition Modal */}
      {selectedProcess && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-navy-900 dark:text-white">
                  {selectedProcess.pidCode} — {selectedProcess.name}
                </h3>
                <p className="text-xs text-slate-500">Process Control Block &amp; State Transition History</p>
              </div>
              <button onClick={() => setSelectedProcess(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                <div className="text-slate-500">Status</div>
                <div className="mt-1"><StatusBadge status={selectedProcess.status} /></div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                <div className="text-slate-500">Memory Req</div>
                <div className="font-mono font-bold mt-1">{selectedProcess.memoryRequirement} MB</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                <div className="text-slate-500">Turnaround Time</div>
                <div className="font-mono font-bold mt-1">{selectedProcess.turnaroundTime ?? '—'}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                <div className="text-slate-500">Waiting Time</div>
                <div className="font-mono font-bold mt-1">{selectedProcess.waitingTime ?? '—'}</div>
              </div>
            </div>

            <h4 className="text-xs font-semibold uppercase text-slate-500 mb-2">State Transitions</h4>
            <div className="max-h-60 overflow-y-auto space-y-2">
              {processLogs.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No transition logs found.</p>
              ) : (
                processLogs.map((log) => (
                  <div key={log.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 text-xs flex items-center justify-between">
                    <div>
                      <span className="font-mono font-semibold text-navy-700 dark:text-sky-400">
                        {log.from_status || 'INIT'} → {log.to_status}
                      </span>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">{log.message}</div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">Tick #{log.tick}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

