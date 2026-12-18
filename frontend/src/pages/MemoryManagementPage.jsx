import React, { useState } from 'react';
import { HardDrive, Plus, Trash2 } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';

const STRATEGIES = [
  { value: 'FIRST_FIT', label: 'First Fit' },
  { value: 'BEST_FIT', label: 'Best Fit' },
  { value: 'WORST_FIT', label: 'Worst Fit' }
];

export default function MemoryManagementPage() {
  const { simState, runAction, notify } = useSimulation();
  const mem = simState.memory || {};
  const blocks = mem.blocks || [];

  const [totalMemory, setTotalMemory] = useState(mem.totalMemory || 1024);
  const [strategy, setStrategy] = useState(mem.strategy || 'FIRST_FIT');
  const [allocProcessId, setAllocProcessId] = useState('');
  const [allocSize, setAllocSize] = useState(128);
  const [customBlockSize, setCustomBlockSize] = useState(256);
  const [customBlockStatus, setCustomBlockStatus] = useState('FREE');

  const handleConfigure = async (e) => {
    e.preventDefault();
    await runAction(
      () => api.configureMemory({ totalMemory: Number(totalMemory), strategy }),
      `Memory configured (${totalMemory} MB, ${strategy})`
    );
  };

  const handleAddBlock = async () => {
    const newBlocks = [
      ...blocks.map((b) => ({ size: b.size, status: b.status === 'RESERVED' ? 'RESERVED' : 'FREE' })),
      { size: Number(customBlockSize), status: customBlockStatus }
    ];
    await runAction(
      () => api.configureMemory({ strategy, blocks: newBlocks }),
      `Added ${customBlockSize} MB ${customBlockStatus} memory partition`
    );
  };

  const handleAllocate = async (e) => {
    e.preventDefault();
    if (!allocProcessId) {
      notify('Select a process first', 'error');
      return;
    }
    const res = await runAction(() =>
      api.allocateMemory({
        processId: Number(allocProcessId),
        requestedSize: Number(allocSize),
        strategy
      })
    );
    if (res.success) {
      notify(`Allocated ${allocSize} MB using ${strategy}`, 'success');
    }
  };

  const getBlockColor = (status) => {
    if (status === 'ALLOCATED') return 'bg-navy-700 text-white border-navy-800';
    if (status === 'RESERVED') return 'bg-amber-500 text-white border-amber-600';
    return 'bg-emerald-500 text-white border-emerald-600';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-sky-600" />
            Memory Management Simulator
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            First Fit, Best Fit, and Worst Fit allocation with internal &amp; external fragmentation tracking.
          </p>
        </div>

        <button
          onClick={() => runAction(() => api.runScenario('memory-contention'), 'Loaded Scenario 2: Memory Contention')}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-sky-500"
        >
          Load Memory Contention Demo
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total RAM</div>
          <div className="text-xl font-bold mt-1">{mem.totalMemory} MB</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Utilization</div>
          <div className="text-xl font-bold text-navy-700 dark:text-sky-400 mt-1">{mem.utilizationPercent}%</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Available Free</div>
          <div className="text-xl font-bold text-emerald-600 mt-1">{mem.freeMemory} MB</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Allocated + OS</div>
          <div className="text-xl font-bold mt-1">{mem.usedMemory} MB</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Internal Frag.</div>
          <div className="text-xl font-bold text-amber-600 mt-1">{mem.internalFragmentation} MB</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">External Frag.</div>
          <div className="text-xl font-bold text-rose-600 mt-1">{mem.externalFragmentationBytes} MB</div>
        </div>
      </div>

      {/* Visual Memory Map */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Visual Memory Allocation Map</h3>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> Free</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-navy-700 inline-block" /> Allocated</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-500 inline-block" /> Reserved (OS)</span>
          </div>
        </div>

        <div className="flex w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 min-h-[76px]">
          {blocks.map((block) => {
            const widthPct = Math.max(8, (block.size / Math.max(1, mem.totalMemory)) * 100);
            return (
              <div
                key={block.blockIndex}
                style={{ width: `${widthPct}%` }}
                className={`${getBlockColor(block.status)} border-r p-2 flex flex-col justify-between text-xs`}
                title={`Block #${block.blockIndex} | Addr: 0x${block.startAddress.toString(16)} | ${block.size} MB | ${block.status}`}
              >
                <div className="flex items-center justify-between font-mono text-[11px] font-bold">
                  <span>B{block.blockIndex}</span>
                  <span>{block.size}MB</span>
                </div>
                <div className="text-[11px] truncate font-medium">
                  {block.status === 'ALLOCATED'
                    ? `${block.processCode || `P${block.processId}`} (${block.requestedSize}MB)`
                    : block.status}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Configure RAM & Strategy */}
        <form onSubmit={handleConfigure} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Configure RAM &amp; Strategy</h3>
          <div>
            <label className="block text-xs font-medium mb-1">Allocation Strategy</label>
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {STRATEGIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Total Memory (MB)</label>
            <input
              type="number"
              min={256}
              step={128}
              value={totalMemory}
              onChange={(e) => setTotalMemory(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <button type="submit" className="w-full py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-white text-xs font-semibold">
            Apply &amp; Reset Partitions
          </button>
        </form>

        {/* Add Memory Block */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Create Memory Partition</h3>
          <div>
            <label className="block text-xs font-medium mb-1">Block Size (MB)</label>
            <input
              type="number"
              min={16}
              step={16}
              value={customBlockSize}
              onChange={(e) => setCustomBlockSize(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Partition Type</label>
            <select
              value={customBlockStatus}
              onChange={(e) => setCustomBlockStatus(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="FREE">Free Partition</option>
              <option value="RESERVED">Reserved (OS Kernel)</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleAddBlock}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-sky-600 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Add Memory Block
          </button>
        </div>

        {/* Manual Allocate */}
        <form onSubmit={handleAllocate} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Allocate Memory to Process</h3>
          <div>
            <label className="block text-xs font-medium mb-1">Target Process</label>
            <select
              value={allocProcessId}
              onChange={(e) => {
                setAllocProcessId(e.target.value);
                const found = (simState.processes || []).find((p) => String(p.id) === e.target.value);
                if (found) setAllocSize(found.memoryRequirement);
              }}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Select Process...</option>
              {(simState.processes || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.pidCode} — {p.name} ({p.memoryRequirement} MB)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Requested Size (MB)</label>
            <input
              type="number"
              min={16}
              value={allocSize}
              onChange={(e) => setAllocSize(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <button type="submit" className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold">
            Allocate Memory
          </button>
        </form>
      </div>

      {/* Block Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Partition Allocation Table</h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[11px]">
            <tr>
              <th className="px-4 py-2.5">Block</th>
              <th className="px-4 py-2.5">Base Address</th>
              <th className="px-4 py-2.5">Partition Size</th>
              <th className="px-4 py-2.5">Requested</th>
              <th className="px-4 py-2.5">Internal Frag</th>
              <th className="px-4 py-2.5">Assigned Process</th>
              <th className="px-4 py-2.5">State</th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {blocks.map((b) => (
              <tr key={b.blockIndex}>
                <td className="px-4 py-2.5 font-mono font-bold">Block #{b.blockIndex}</td>
                <td className="px-4 py-2.5 font-mono">0x{b.startAddress.toString(16).padStart(4, '0')}</td>
                <td className="px-4 py-2.5 font-mono">{b.size} MB</td>
                <td className="px-4 py-2.5 font-mono">{b.requestedSize || 0} MB</td>
                <td className="px-4 py-2.5 font-mono text-amber-600">{b.internalFragmentation || 0} MB</td>
                <td className="px-4 py-2.5 font-mono">{b.processCode ? `${b.processCode} (${b.processName})` : '—'}</td>
                <td className="px-4 py-2.5 font-semibold">{b.status}</td>
                <td className="px-4 py-2.5 text-right">
                  {b.status === 'ALLOCATED' && b.processId && (
                    <button
                      onClick={() => runAction(() => api.deallocateMemory({ processId: b.processId }), `Freed memory for ${b.processCode}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="w-3 h-3" /> Deallocate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

