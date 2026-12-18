import React, { useState } from 'react';
import { Save, Settings as SettingsIcon } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';

export default function SettingsPage() {
  const { simState, runAction, darkMode, setDarkMode } = useSimulation();
  const s = simState.session || {};

  const [form, setForm] = useState({
    cpuAlgorithm: s.cpuAlgorithm || 'FCFS',
    timeQuantum: s.timeQuantum || 2,
    memoryStrategy: s.memoryStrategy || 'FIRST_FIT',
    totalMemory: s.totalMemory || 1024,
    tickIntervalMs: s.tickIntervalMs || 1000
  });

  const handleSave = async (e) => {
    e.preventDefault();
    await runAction(
      () =>
        api.updateSettings({
          ...form,
          timeQuantum: Number(form.timeQuantum),
          totalMemory: Number(form.totalMemory),
          tickIntervalMs: Number(form.tickIntervalMs)
        }),
      'Simulation settings saved to PostgreSQL'
    );
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
          <SettingsIcon className="w-5 h-5 text-sky-600" />
          Simulation &amp; Appearance Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Configure global OS scheduler defaults, RAM partition strategy, tick speed, and UI theme.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Default CPU Algorithm</label>
            <select
              value={form.cpuAlgorithm}
              onChange={(e) => setForm({ ...form, cpuAlgorithm: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="FCFS">FCFS (First Come First Serve)</option>
              <option value="SJF">SJF (Shortest Job First)</option>
              <option value="SRTF">SRTF (Preemptive SJF)</option>
              <option value="RR">Round Robin (RR)</option>
              <option value="PRIORITY">Priority Scheduling</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Round Robin Time Quantum</label>
            <input
              type="number"
              min={1}
              max={20}
              value={form.timeQuantum}
              onChange={(e) => setForm({ ...form, timeQuantum: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Memory Allocation Strategy</label>
            <select
              value={form.memoryStrategy}
              onChange={(e) => setForm({ ...form, memoryStrategy: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="FIRST_FIT">First Fit</option>
              <option value="BEST_FIT">Best Fit</option>
              <option value="WORST_FIT">Worst Fit</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Total Memory Size (MB)</label>
            <input
              type="number"
              min={256}
              step={128}
              value={form.totalMemory}
              onChange={(e) => setForm({ ...form, totalMemory: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Simulation Tick Interval (ms)</label>
            <input
              type="number"
              min={250}
              max={5000}
              step={250}
              value={form.tickIntervalMs}
              onChange={(e) => setForm({ ...form, tickIntervalMs: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Theme: {darkMode ? 'Dark Mode' : 'Light Mode'} (Click to Switch)
            </button>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-xs font-semibold"
          >
            <Save className="w-3.5 h-3.5" /> Save Configuration
          </button>
        </div>
      </form>
    </div>
  );
}

