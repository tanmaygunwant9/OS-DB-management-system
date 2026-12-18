import React, { useState } from 'react';
import {
  LayoutDashboard,
  Cpu,
  HardDrive,
  Database,
  Lock,
  GitCompare,
  AlertTriangle,
  BarChart3,
  Table2,
  Settings,
  Layers,
  Play,
  Pause,
  RotateCcw,
  StepForward,
  Sun,
  Moon,

  LogOut,
  Menu,
  X,
  Server
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import StatusBadge from './StatusBadge';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'processes', label: 'Processes', icon: Layers },
  { id: 'cpu', label: 'CPU Scheduling', icon: Cpu },
  { id: 'memory', label: 'Memory', icon: HardDrive },
  { id: 'transactions', label: 'Transactions', icon: Database },
  { id: 'locks', label: 'Locks', icon: Lock },
  { id: 'concurrency', label: 'Concurrency Control', icon: GitCompare },
  { id: 'deadlocks', label: 'Deadlock Detection', icon: AlertTriangle },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'records', label: 'Database Records', icon: Table2 },
  { id: 'settings', label: 'Settings', icon: Settings }
];

const SCENARIOS = [
  { key: 'normal-execution', label: 'Scenario 1: Normal Execution' },
  { key: 'memory-contention', label: 'Scenario 2: Memory Contention' },
  { key: 'lock-conflict', label: 'Scenario 3: DB Lock Conflict' },
  { key: 'deadlock', label: 'Scenario 4: Deadlock & Recovery' },
  { key: 'cpu-comparison', label: 'Scenario 5: CPU Comparison' }
];

export default function Layout({ activePage, onNavigate, children }) {
  const {
    simState,
    dbConnected,
    errorBanner,
    toast,
    darkMode,
    setDarkMode,
    user,

    logoutUser,
    notify,
    runAction
  } = useSimulation();

  const [hint, setHint] = useState(null);
  function showHint(event, label) {
    const {top, height} = event.currentTarget.getBoundingClientRect();
    setHint({label, y: top + height / 2});
  }
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedScenario, setSelectedScenario] = useState('');

  const simStatus = simState.session?.status || 'IDLE';
  const tickCount = simState.session?.tickCount || 0;

  const handleScenarioChange = async (e) => {
    const key = e.target.value;
    setSelectedScenario('');
    if (!key) return;
    await runAction(() => api.runScenario(key), `Loaded ${key.replace('-', ' ')} scenario`);
    if (key === 'deadlock') onNavigate('deadlocks');
    else if (key === 'lock-conflict') onNavigate('concurrency');
    else if (key === 'memory-contention') onNavigate('memory');
    else if (key === 'cpu-comparison') onNavigate('cpu');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className="dock">
      <aside
        className={`fixed md:sticky top-0 h-dvh shrink-0 inset-y-0 left-0 z-40 w-64 bg-navy-900 text-slate-100 flex flex-col border-r border-navy-800 transform transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sky-500 flex items-center justify-center text-navy-950 font-bold shadow-sm">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight text-white">OS-DB Manager</div>
              <div className="text-[11px] text-sky-300">OS &amp; DBMS Simulator</div>
            </div>
          </div>
          <button aria-label="Close navigation" onClick={() => setSidebarOpen(false)} className="md:hidden text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav onScroll={() => setHint(null)} aria-label="Main navigation" className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const showDeadlockAlert = item.id === 'deadlocks' && simState.deadlock?.hasDeadlock;
            return (
              <React.Fragment key={item.id}>
              {['dashboard','transactions','reports'].includes(item.id) && <div className="groupLabel">{{dashboard:'Workspace',transactions:'Database',reports:'Tools'}[item.id]}</div>}
              <button
                aria-label={item.label}
                onMouseEnter={e => showHint(e, item.label)}
                onMouseLeave={() => setHint(null)}
                onFocus={e => { if (e.currentTarget.matches(':focus-visible')) showHint(e, item.label); }}
                onBlur={() => setHint(null)}
                onKeyDown={e => { if (e.key === 'Escape') setHint(null); }}
                aria-current={active ? "page" : undefined} key={item.id}
                onClick={() => {
                  onNavigate(item.id); window.scrollTo(0,0);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="navText">{item.label}</span>
                </span>
                {showDeadlockAlert && (
                  <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" title="Deadlock detected" />
                )}
              </button></React.Fragment>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 text-xs text-slate-400 space-y-1.5">
          <div className="dbMark" title={dbConnected ? 'PostgreSQL connected' : 'PostgreSQL disconnected'}><Database size={19}/><i style={{background:dbConnected?'#15bc92':'#ef476b'}}/></div>
          <div className="flex items-center justify-between">
            <span>PostgreSQL Engine</span>
            <span className={`font-semibold ${dbConnected ? 'text-emerald-400' : 'text-rose-400'}`}>
              {dbConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Scheduler / RAM</span>
            <span className="text-sky-300 font-mono">
              {simState.session?.cpuAlgorithm} · {simState.session?.memoryStrategy?.replace('_FIT', '')}
            </span>
          </div>
        </div>
      </aside>
      {hint && <div key={hint.label} aria-hidden="true" className="navHint" style={{top:hint.y}}>{hint.label}</div>}
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open navigation" onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Simulation</span>
              <StatusBadge status={simStatus} />
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                Tick #{tickCount}
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <select
              value={selectedScenario}
              onChange={handleScenarioChange}
              className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
              aria-label="Load Demo Scenario"
            >
              <option value="">Load scenario</option>
              {SCENARIOS.map((sc) => (
                <option key={sc.key} value={sc.key}>
                  {sc.label}
                </option>
              ))}
            </select>

            {simStatus !== 'RUNNING' ? (
              <button
                onClick={() =>
                  runAction(
                    () => (simStatus === 'PAUSED' ? api.resumeSimulation() : api.startSimulation()),
                    simStatus === 'PAUSED' ? 'Simulation resumed' : 'Simulation started'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-navy-800 hover:bg-navy-700 text-white transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                {simStatus === 'PAUSED' ? 'Resume' : 'Start'}
              </button>
            ) : (
              <button
                onClick={() => runAction(() => api.pauseSimulation(), 'Simulation paused')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white transition-colors"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause
              </button>
            )}

            <button
              onClick={() => runAction(() => api.stepSimulation())}
              disabled={simStatus === 'RUNNING'}
              title="Execute single simulation tick"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
            >
              <StepForward className="w-3.5 h-3.5" />
              Step
            </button>

            <button
              onClick={() => runAction(() => api.resetSimulation(), 'Simulation reset')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>

            {user && (
              <button
                aria-label="Sign out" onClick={logoutUser}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                title={`Signed in as ${user.username}`}
              >
                <span className="hidden md:inline font-semibold text-navy-800 dark:text-sky-300">{user.username}</span>
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* DB Connection Warning */}
        {errorBanner && (
          <div className="bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 px-6 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between">
            <span>
              <strong>Backend / PostgreSQL Notice:</strong> {errorBanner}
            </span>
          </div>
        )}

        {/* Toast */}
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium border ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white border-rose-700'
                : toast.type === 'success'
                ? 'bg-navy-800 text-white border-navy-900'
                : 'bg-slate-800 text-white border-slate-900'
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 min-w-0 space-y-6">
          {children}
        </main>
      </div>

    </div>
  );
}
