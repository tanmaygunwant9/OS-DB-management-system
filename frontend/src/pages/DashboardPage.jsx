import React from 'react';
import {
  Activity, ArrowUpRight, GitBranch,
  CheckCircle,
  Clock,
  Cpu,
  Database,
  HardDrive,
  Layers,
  Lock,
  Play,
  RotateCcw,
  XCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import ExecutionPipeline from '../components/ExecutionPipeline';
import StatusBadge from '../components/StatusBadge';

const STATUS_COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8778ee', '#64748b'];

export default function DashboardPage({ onNavigate }) {
  const { simState, runAction } = useSimulation();
  const m = simState.metrics || {};
  const session = simState.session || {};

  const cards = [
    { label: 'Total Processes', value: m.totalProcesses ?? 0, icon: Layers },
    { label: 'Running Processes', value: m.runningProcesses ?? 0, icon: Play },
    { label: 'Waiting / Ready', value: m.waitingProcesses ?? 0, icon: Clock },
    { label: 'Completed processes', value: m.completedProcesses ?? 0, icon: CheckCircle },
    { label: 'CPU Utilization', value: `${m.currentCpu ?? 0}%`, icon: Cpu },
    { label: 'Memory Utilization', value: `${m.memoryUtilization ?? 0}%`, icon: HardDrive },
    { label: 'Active Transactions', value: m.activeTransactions ?? 0, icon: Database },
    { label: 'Committed transactions', value: m.committedTransactions ?? 0, icon: CheckCircle },
    { label: 'Rolled back transactions', value: m.rolledBackTransactions ?? 0, icon: XCircle },
    { label: 'Active Locks', value: m.activeLocks ?? 0, icon: Lock }
  ];

  const statusCounts = ['Ready', 'Running', 'Waiting', 'Blocked', 'Completed', 'New']
    .map((status) => ({
      name: status,
      value: (simState.processes || []).filter((p) => p.status === status).length
    }))
    .filter((d) => d.value > 0);

  const cpuChartData = simState.cpuHistory?.length > 0
    ? simState.cpuHistory
    : [{ tick: 'T0', utilization: 0, avgUtilization: 0 }];

  const memChartData = simState.memoryHistory?.length > 0
    ? simState.memoryHistory
    : [{ tick: 'T0', utilization: simState.memory?.utilizationPercent || 0 }];

  return (
    <div className="space-y-6">
      <section className="hero">
        <img src="/processor.svg" alt="" />
        <div className="relative">
          <div className="eyebrow"><Activity size={16}/> OS + DBMS SIMULATOR</div>
          <h1>System overview</h1>
          <p>Load a scenario, then press Start or advance one tick with Step.</p>
          <div className="flex flex-wrap gap-3 mt-5">
            <button onClick={() => runAction(() => api.runScenario('normal-execution'), 'Normal execution loaded')}><Layers size={16}/>Load demo</button>
            <button onClick={() => {runAction(() => api.runScenario('deadlock'), 'Deadlock scenario loaded'); onNavigate('deadlocks')}}><GitBranch size={16}/>Simulate deadlock</button>
          </div>
        </div>
      </section>
      <section className="meters">
        {[0,4,5,6].map((i,k)=>{
          const {icon:Icon,value}=cards[i]
          return <button key={i} onClick={()=>onNavigate(['processes','cpu','memory','transactions'][k])}>
            <span><Icon size={18}/>{['Processes','CPU now','Memory usage','Active transactions'][k]}<ArrowUpRight size={16}/></span>
            <strong>{value}</strong>
            {(k===1||k===2) ? <div className="rail"><div style={{width:value}}/></div> :
            <small>{k===0 ? cards[1].value+' running · '+cards[2].value+' waiting / ready' : cards[9].value+' active locks'}</small>}
          </button>
        })}
      </section>
      <div className="summaryStrip">
        {[3,7,8].map(i=>{const {icon:Icon,label,value}=cards[i];return <div key={i}><Icon size={17}/>{label}<b>{value}</b></div>})}
      </div>

      {/* Live Execution Pipeline */}
      <ExecutionPipeline
        processes={simState.processes}
        transactions={simState.transactions}
        locks={simState.locks}
        memory={simState.memory}
      />

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* CPU Utilization Graph */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white">CPU Utilization (%)</h3>
            <span className="text-xs font-mono text-sky-600 dark:text-sky-400">{session.cpuAlgorithm} · Average {m.cpuUtilization ?? 0}%</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cpuChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="tick" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="avgUtilization" name="Avg CPU %" stroke="#8778ee" fill="#988afa40" strokeWidth={2} />
                <Area type="stepAfter" dataKey="utilization" name="Tick Active %" stroke="#0fa998" fill="#12bfa327" strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Memory Utilization Graph */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Memory Utilization (%)</h3>
            <span className="text-xs font-mono text-sky-600 dark:text-sky-400">{simState.memory?.usedMemory} / {simState.memory?.totalMemory} MB</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={memChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="tick" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="utilization" name="RAM Used %" stroke="#0fa998" fill="#12bfa338" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Process Status Distribution */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Process Status Distribution</h3>
            <StatusBadge status={session.status} />
          </div>
          <div className="h-56 flex items-center justify-center">
            {statusCounts.length === 0 ? (
              <div className="text-xs text-slate-400 text-center">
                No processes queued yet.<br />Add processes or load a demo scenario.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusCounts} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={72} paddingAngle={3}>
                    {statusCounts.map((entry, idx) => (
                      <Cell key={entry.name} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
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

      {/* Transaction Timeline & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Transaction Execution Timeline */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-600" />
              Transaction Execution Timeline
            </h3>
            <button onClick={() => onNavigate('transactions')} className="text-xs text-sky-600 hover:underline">
              Open Transactions
            </button>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {(simState.transactions || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No transactions recorded in current session.</p>
            ) : (
              [...simState.transactions].reverse().slice(0, 8).map((txn) => (
                <div
                  key={txn.id}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-navy-800 dark:text-sky-300">{txn.txnCode}</span>
                    <div>
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {txn.operation} on <span className="font-mono">{txn.targetRecordKey || 'N/A'}</span>
                        {txn.pidCode ? ` (${txn.pidCode})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Stage {txn.lifecycleStage}/7 {txn.executionMs ? `· ${txn.executionMs} ms` : ''}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={txn.status} />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent System Activities */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-600" />
              Recent System Activities
            </h3>
            <span className="text-[11px] text-slate-400">Live Engine Audit Log</span>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {(simState.activityLogs || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No activity events yet.</p>
            ) : (
              simState.activityLogs.slice(0, 15).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start gap-2.5 p-2 rounded-lg border border-slate-100 dark:border-slate-800 text-xs"
                >
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-navy-50 dark:bg-slate-800 text-navy-800 dark:text-sky-300 shrink-0">
                    T{log.tick} · {log.category}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300 leading-snug">{log.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

