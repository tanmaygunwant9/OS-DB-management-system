import React, { useEffect, useState } from 'react';
import { BarChart3, Download, RefreshCw } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { api } from '../services/api';
import { useSimulation } from '../context/SimulationContext';

const COLORS = ['#0284c7', '#10b981', '#f59e0b', '#e11d48', '#1e40af', '#64748b'];

export default function ReportsAnalyticsPage() {
  const { simState, notify } = useSimulation();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadReport = async () => {
    setLoading(true);
    try {
      const res = await api.getReportPerformance();
      setReport(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [simState.session?.tickCount, simState.transactions?.length]);

  const handleExportCsv = async () => {
    try {
      const csv = await api.exportReportCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `os-db-manager-report-${Date.now()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      notify('Exported CSV report', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const s = report?.summary || {};
  const txnData = (report?.txnBreakdown || []).filter((d) => d.count > 0);
  const procData = (report?.statusDistribution || []).filter((d) => d.count > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-600" />
            Reports &amp; Performance Analytics
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live OS scheduling metrics, transaction reliability statistics, and CSV report export.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={loadReport}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-navy-800 hover:bg-navy-700 text-white"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">CPU Utilization</div>
          <div className="text-xl font-bold mt-1">{s.cpuUtilization ?? 0}%</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Memory Utilization</div>
          <div className="text-xl font-bold mt-1">{s.memoryUtilization ?? 0}%</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Avg Wait / TAT</div>
          <div className="text-xl font-bold mt-1">{s.avgWaitingTime ?? 0} / {s.avgTurnaroundTime ?? 0}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Txn Success / Fail</div>
          <div className="text-xl font-bold text-emerald-600 mt-1">
            {s.transactionSuccessRate ?? 0}% / <span className="text-rose-600">{s.transactionFailureRate ?? 0}%</span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Rollbacks / Deadlocks</div>
          <div className="text-xl font-bold text-rose-600 mt-1">
            {s.rollbackCount ?? 0} / {s.deadlockCount ?? 0}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Line Chart: CPU & Memory History */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">CPU &amp; Memory Utilization Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={(simState.cpuHistory || []).map((c, idx) => ({
                  tick: c.tick,
                  cpu: c.avgUtilization,
                  memory: simState.memoryHistory?.[idx]?.utilization ?? 0
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="tick" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="cpu" name="CPU Avg %" stroke="#1e40af" strokeWidth={2} />
                <Line type="monotone" dataKey="memory" name="RAM %" stroke="#0284c7" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Bar Chart: Algorithm Comparison */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">Scheduling Algorithm Comparison</h3>
          <div className="h-64">
            {(report?.algorithmComparison || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Add processes to view CPU scheduling comparison metrics.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.algorithmComparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="algorithm" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="avgWaitingTime" name="Avg Waiting" fill="#0284c7" />
                  <Bar dataKey="avgTurnaroundTime" name="Avg Turnaround" fill="#1e3a8a" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Pie Chart: Process States */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">Process Lifecycle Distribution</h3>
          <div className="h-60">
            {procData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No process data yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={procData} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={75} label>
                    {procData.map((entry, idx) => (
                      <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Pie Chart: Transaction Breakdown */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">
            Transaction Outcomes (Avg Exec: {s.avgTransactionExecutionMs ?? 0} ms)
          </h3>
          <div className="h-60">
            {txnData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No transaction data yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={txnData} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={75} label>
                    {txnData.map((entry, idx) => (
                      <Cell key={entry.name} fill={COLORS[(idx + 1) % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

