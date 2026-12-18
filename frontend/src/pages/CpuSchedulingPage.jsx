import React, { useState, useEffect } from 'react';
import { BarChart3, Cpu, Play } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';

const ALGORITHMS = [
  { value: 'FCFS', label: 'First Come First Serve (FCFS)' },
  { value: 'SJF', label: 'Shortest Job First (SJF – Non-preemptive)' },
  { value: 'SRTF', label: 'Shortest Remaining Time First (SRTF)' },
  { value: 'RR', label: 'Round Robin (RR)' },
  { value: 'PRIORITY', label: 'Priority Scheduling (Non-preemptive)' }
];

const GANTT_PALETTE = [
  'bg-navy-800 text-white',
  'bg-sky-600 text-white',
  'bg-emerald-600 text-white',
  'bg-indigo-600 text-white',
  'bg-cyan-700 text-white',
  'bg-blue-700 text-white'
];

export default function CpuSchedulingPage() {
  const { simState, notify } = useSimulation();
  const [algorithm, setAlgorithm] = useState(simState.session?.cpuAlgorithm || 'FCFS');
  const [timeQuantum, setTimeQuantum] = useState(simState.session?.timeQuantum || 2);
  const [result, setResult] = useState(simState.lastCpuResult || null);
  const [comparison, setComparison] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (simState.lastCpuResult && !result) {
      setResult(simState.lastCpuResult);
    }
  }, [simState.lastCpuResult, result]);

  const handleRun = async () => {
    if ((simState.processes || []).length === 0) {
      notify('Add processes or load Scenario 5 first.', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await api.simulateCpu({ algorithm, timeQuantum: Number(timeQuantum) });
      setResult(res.result);
      notify(`Executed ${algorithm} scheduling`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCompare = async () => {
    if ((simState.processes || []).length === 0) {
      notify('Add processes or load Scenario 5 first.', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await api.compareCpu({ timeQuantum: Number(timeQuantum) });
      setComparison(res.comparison || []);
      notify('Compared all 5 scheduling algorithms', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const totalMakespan = result?.summary?.totalMakespan || 1;
  const pidColorMap = {};
  let colorIdx = 0;
  for (const seg of result?.ganttChart || []) {
    if (!seg.isIdle && !pidColorMap[seg.pidCode]) {
      pidColorMap[seg.pidCode] = GANTT_PALETTE[colorIdx % GANTT_PALETTE.length];
      colorIdx += 1;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
            <Cpu className="w-5 h-5 text-sky-600" />
            CPU Scheduling Simulator
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Execute FCFS, SJF, SRTF, Round Robin, and Priority Scheduling with interactive Gantt Charts.
          </p>
        </div>

        <button
          onClick={async () => {
            const res = await api.runScenario('cpu-comparison');
            setComparison(res.comparison || []);
            setResult(res.cpuResult || null);
            notify('Loaded Scenario 5: CPU Scheduling Comparison', 'success');
          }}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-sky-500"
        >
          Load Comparison Workload
        </button>
      </div>

      {/* Configuration Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-wrap items-end gap-4">
        <div className="min-w-[240px] flex-1">
          <label className="block text-xs font-medium mb-1">Scheduling Algorithm</label>
          <select
            value={algorithm}
            onChange={(e) => setAlgorithm(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            {ALGORITHMS.map((a) => (
              <option key={a.value} value={a.value}>{a.label}</option>
            ))}
          </select>
        </div>

        <div className="w-36">
          <label className="block text-xs font-medium mb-1">Time Quantum (RR)</label>
          <input
            type="number"
            min={1}
            max={20}
            value={timeQuantum}
            onChange={(e) => setTimeQuantum(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <button
          onClick={handleRun}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-xs font-semibold disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          Execute Scheduling
        </button>

        <button
          onClick={handleCompare}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-sky-600 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-semibold disabled:opacity-50"
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Compare Algorithms
        </button>
      </div>

      {/* Summary Cards */}
      {result && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Avg Waiting Time</div>
            <div className="text-2xl font-bold text-navy-900 dark:text-white mt-1">{result.summary.avgWaitingTime}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Avg Turnaround Time</div>
            <div className="text-2xl font-bold text-navy-900 dark:text-white mt-1">{result.summary.avgTurnaroundTime}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Avg Response Time</div>
            <div className="text-2xl font-bold text-navy-900 dark:text-white mt-1">{result.summary.avgResponseTime}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">CPU Utilization</div>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{result.summary.cpuUtilization}%</div>
          </div>
        </div>
      )}

      {/* Interactive Gantt Chart */}
      {result?.ganttChart?.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">
            CPU Execution Gantt Chart ({result.algorithm})
          </h3>
          <div className="flex w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 min-h-[56px]">
            {result.ganttChart.map((seg, idx) => {
              const duration = seg.end - seg.start;
              const widthPct = Math.max(4, (duration / totalMakespan) * 100);
              const colorClass = seg.isIdle
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                : pidColorMap[seg.pidCode];
              return (
                <div
                  key={`${seg.pidCode}-${seg.start}-${idx}`}
                  style={{ width: `${widthPct}%` }}
                  title={`${seg.pidCode} (${seg.name}): ${seg.start} → ${seg.end}`}
                  className={`${colorClass} flex flex-col items-center justify-center border-r border-white/20 px-1 py-2 text-xs transition-all`}
                >
                  <span className="font-mono font-bold truncate">{seg.pidCode}</span>
                  <span className="text-[10px] opacity-90">{seg.start}–{seg.end}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Process Metrics Table */}
      {result?.processMetrics?.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Process Scheduling Calculations</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">PID</th>
                  <th className="px-4 py-2.5">Process</th>
                  <th className="px-4 py-2.5">Arrival</th>
                  <th className="px-4 py-2.5">Burst</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Completion</th>
                  <th className="px-4 py-2.5">Turnaround</th>
                  <th className="px-4 py-2.5">Waiting</th>
                  <th className="px-4 py-2.5">Response</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {result.processMetrics.map((m) => (
                  <tr key={m.pidCode}>
                    <td className="px-4 py-2.5 font-mono font-bold text-navy-800 dark:text-sky-300">{m.pidCode}</td>
                    <td className="px-4 py-2.5">{m.name}</td>
                    <td className="px-4 py-2.5 font-mono">{m.arrivalTime}</td>
                    <td className="px-4 py-2.5 font-mono">{m.burstTime}</td>
                    <td className="px-4 py-2.5 font-mono">P{m.priority}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold">{m.completionTime}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-sky-700 dark:text-sky-400">{m.turnaroundTime}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-amber-700 dark:text-amber-400">{m.waitingTime}</td>
                    <td className="px-4 py-2.5 font-mono">{m.responseTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Algorithm Comparison */}
      {comparison.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">
              Algorithm Performance Comparison
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="algorithm" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="avgWaitingTime" name="Avg Waiting" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="avgTurnaroundTime" name="Avg Turnaround" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="avgResponseTime" name="Avg Response" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Comparison Matrix</h3>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">Algorithm</th>
                  <th className="px-4 py-2.5">Avg Wait</th>
                  <th className="px-4 py-2.5">Avg TAT</th>
                  <th className="px-4 py-2.5">Avg Resp</th>
                  <th className="px-4 py-2.5">CPU Util</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {comparison.map((row) => (
                  <tr key={row.algorithm}>
                    <td className="px-4 py-2.5 font-mono font-bold text-navy-800 dark:text-sky-300">{row.algorithm}</td>
                    <td className="px-4 py-2.5 font-mono">{row.avgWaitingTime}</td>
                    <td className="px-4 py-2.5 font-mono">{row.avgTurnaroundTime}</td>
                    <td className="px-4 py-2.5 font-mono">{row.avgResponseTime}</td>
                    <td className="px-4 py-2.5 font-mono text-emerald-600">{row.cpuUtilization}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

