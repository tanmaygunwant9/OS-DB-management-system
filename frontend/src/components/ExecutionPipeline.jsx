import React from 'react';
import { ArrowRight, CheckCircle2, Cpu, Database, HardDrive, Layers, Lock, RotateCcw, ShieldCheck } from 'lucide-react';

const STAGES = [
  { key: 'CREATED', label: 'Process Created', icon: Layers, desc: 'PCB & Transaction initialized' },
  { key: 'READY', label: 'Ready Queue', icon: Cpu, desc: 'Awaiting CPU scheduler' },
  { key: 'MEMORY', label: 'Memory Allocation', icon: HardDrive, desc: 'First / Best / Worst Fit' },
  { key: 'CPU_SCHED', label: 'CPU Execution', icon: Cpu, desc: 'Active burst slice' },
  { key: 'LOCK_REQ', label: 'Lock Acquisition', icon: Lock, desc: 'S-Lock / X-Lock check' },
  { key: 'DB_ACCESS', label: 'PostgreSQL Access', icon: Database, desc: 'Stage SQL operation' },
  { key: 'COMMIT', label: 'Commit / Rollback', icon: ShieldCheck, desc: 'ACID finalization' },
  { key: 'RELEASE', label: 'Resource Release', icon: CheckCircle2, desc: 'Locks & RAM freed' }
];

export default function ExecutionPipeline({ processes = [], transactions = [], locks = [], memory = {} }) {
  const stageCounts = {
    CREATED: processes.filter((p) => p.status === 'New').length,
    READY: processes.filter((p) => p.status === 'Ready' || p.status === 'Waiting').length,
    MEMORY: (memory.blocks || []).filter((b) => b.status === 'ALLOCATED').length,
    CPU_SCHED: processes.filter((p) => p.status === 'Running').length,
    LOCK_REQ: locks.filter((l) => l.status === 'WAITING').length + transactions.filter((t) => t.status === 'WAITING_LOCK').length,
    DB_ACCESS: transactions.filter((t) => t.status === 'EXECUTING' || t.status === 'DB_ACCESS').length,
    COMMIT: transactions.filter((t) => t.status === 'COMMITTED' || t.status === 'ROLLED_BACK').length,
    RELEASE: processes.filter((p) => p.status === 'Completed' || p.status === 'Terminated').length
  };

  const activeItemsByStage = {
    CREATED: processes.filter((p) => p.status === 'New').map((p) => p.pidCode),
    READY: processes.filter((p) => p.status === 'Ready' || p.status === 'Waiting').map((p) => p.pidCode),
    MEMORY: (memory.blocks || []).filter((b) => b.status === 'ALLOCATED' && b.processCode).map((b) => b.processCode),
    CPU_SCHED: processes.filter((p) => p.status === 'Running').map((p) => p.pidCode),
    LOCK_REQ: transactions.filter((t) => t.status === 'WAITING_LOCK').map((t) => t.txnCode),
    DB_ACCESS: transactions.filter((t) => ['EXECUTING', 'DB_ACCESS'].includes(t.status)).map((t) => t.txnCode),
    COMMIT: transactions.filter((t) => ['COMMITTED', 'ROLLED_BACK'].includes(t.status)).slice(-3).map((t) => t.txnCode),
    RELEASE: processes.filter((p) => p.status === 'Completed').slice(-3).map((p) => p.pidCode)
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-sky-600" />
            Execution pipeline
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Follow each process from creation to resource release.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 2xl:grid-cols-8 gap-3">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const count = stageCounts[stage.key];
          const badges = activeItemsByStage[stage.key] || [];
          const isActive = count > 0;

          return (
            <div key={stage.key} className="relative flex items-stretch">
              <div
                className={`w-full rounded-lg border p-3 transition-all duration-300 ${
                  isActive
                    ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30 dark:border-sky-700 shadow-sm'
                    : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div
                    className={`p-1.5 rounded-md ${
                      isActive
                        ? 'bg-navy-800 text-white dark:bg-sky-600'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-navy-800 text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                  {stage.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  {stage.desc}
                </div>
                {badges.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {badges.map((code) => (
                      <span
                        key={code}
                        className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 text-navy-800 dark:text-sky-300"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {idx < STAGES.length - 1 && (
                <div className="hidden xl:flex items-center justify-center -mr-2.5 ml-0.5 z-10 text-slate-300 dark:text-slate-600">
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

