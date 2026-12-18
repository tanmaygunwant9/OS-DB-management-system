import React from 'react';
import { AlertTriangle, CheckCircle2, Info, RefreshCw, ShieldAlert } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function DeadlockDetectionPage() {
  const { simState, runAction } = useSimulation();
  const dl = simState.deadlock || {};
  const rag = dl.rag || { transactions: [], resources: [], allocationEdges: [], requestEdges: [] };
  const txns = rag.transactions || [];
  const resources = rag.resources || [];

  // Position nodes cleanly in two vertical columns for SVG Resource Allocation Graph
  const txnPositions = {};
  const resPositions = {};
  const svgHeight = Math.max(240, Math.max(txns.length, resources.length) * 85 + 40);

  txns.forEach((t, idx) => {
    txnPositions[t.id] = { x: 140, y: 55 + idx * 80, ...t };
  });
  resources.forEach((r, idx) => {
    resPositions[r.id] = { x: 460, y: 55 + idx * 80, ...r };
  });

  const cycleTxnSet = new Set();
  for (const cycle of dl.cycles || []) {
    for (const node of cycle) cycleTxnSet.add(`T-${node.txnId}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            Deadlock Detection &amp; Recovery (RAG + Wait-For Graph)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Detect circular wait cycles in the Wait-For Graph, inspect Resource Allocation edges, and resolve via victim rollback.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => runAction(() => api.simulateDeadlock(), 'Simulated Deadlock: T1 <-> T2 cycle created')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Simulate Deadlock (T1 ↔ T2)
          </button>
          <button
            onClick={() => runAction(() => api.detectDeadlocks(), 'Ran cycle detection scan')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-sky-500"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Run Cycle Detection
          </button>
        </div>
      </div>

      {/* Deadlock Alert Banner */}
      {dl.hasDeadlock ? (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-rose-800 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4" />
              DEADLOCK DETECTED IN WAIT-FOR GRAPH
            </div>
            <div className="text-xs text-rose-700 dark:text-rose-200">
              Cycle: <span className="font-mono font-bold">
                {(dl.cycles || []).map((c) => c.map((n) => n.txnCode).join(' → ')).join(' | ')}
              </span>
            </div>
            {dl.suggestedVictim && (
              <div className="text-xs text-rose-700 dark:text-rose-300">
                Suggested Victim: <strong>{dl.suggestedVictim.txnCode}</strong> ({dl.suggestedVictim.reason})
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {(dl.involvedTransactions || []).map((vt) => (
              <button
                key={vt.txnId}
                onClick={() => runAction(() => api.resolveDeadlock(vt.txnId), `Rolled back ${vt.txnCode} and resolved deadlock`)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  dl.suggestedVictim?.txnId === vt.txnId
                    ? 'bg-rose-700 hover:bg-rose-800 text-white'
                    : 'bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                }`}
              >
                Rollback Victim {vt.txnCode}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>No deadlock cycles currently detected in the system.</span>
        </div>
      )}

      {/* Resource Allocation Graph (RAG) Visualization + Wait-For Graph */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white">
              Resource Allocation Graph (RAG)
            </h3>
            <div className="flex items-center gap-4 text-[11px]">
              <span className="text-emerald-600 font-semibold">───► Allocation (R → T)</span>
              <span className="text-rose-600 font-semibold">- - ► Request (T → R)</span>
            </div>
          </div>

          {txns.length === 0 && resources.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No active resource allocations or lock requests. Click &ldquo;Simulate Deadlock&rdquo; to visualize a cycle.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <svg width="600" height={svgHeight} className="mx-auto">
                <defs>
                  <marker id="arrow-alloc" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill="#059669" />
                  </marker>
                  <marker id="arrow-req" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill="#e11d48" />
                  </marker>
                </defs>

                {/* Allocation Edges: Resource -> Transaction */}
                {rag.allocationEdges.map((edge, idx) => {
                  const from = resPositions[edge.from];
                  const to = txnPositions[edge.to];
                  if (!from || !to) return null;
                  return (
                    <g key={`alloc-${idx}`}>
                      <line
                        x1={from.x - 36}
                        y1={from.y}
                        x2={to.x + 34}
                        y2={to.y}
                        stroke="#059669"
                        strokeWidth="2.2"
                        markerEnd="url(#arrow-alloc)"
                      />
                      <text
                        x={(from.x + to.x) / 2}
                        y={(from.y + to.y) / 2 - 6}
                        fontSize="10"
                        fill="#059669"
                        textAnchor="middle"
                        fontWeight="bold"
                      >
                        {edge.lockType}-Held
                      </text>
                    </g>
                  );
                })}

                {/* Request Edges: Transaction -> Resource */}
                {rag.requestEdges.map((edge, idx) => {
                  const from = txnPositions[edge.from];
                  const to = resPositions[edge.to];
                  if (!from || !to) return null;
                  return (
                    <g key={`req-${idx}`}>
                      <line
                        x1={from.x + 34}
                        y1={from.y + 8}
                        x2={to.x - 36}
                        y2={to.y + 8}
                        stroke="#e11d48"
                        strokeWidth="2.2"
                        strokeDasharray="5,4"
                        markerEnd="url(#arrow-req)"
                      />
                      <text
                        x={(from.x + to.x) / 2}
                        y={(from.y + to.y) / 2 + 18}
                        fontSize="10"
                        fill="#e11d48"
                        textAnchor="middle"
                        fontWeight="bold"
                      >
                        {edge.lockType}-Wait
                      </text>
                    </g>
                  );
                })}

                {/* Transaction / Process Nodes (Circles) */}
                {txns.map((t) => {
                  const pos = txnPositions[t.id];
                  const inCycle = cycleTxnSet.has(t.id);
                  return (
                    <g key={t.id}>
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r="28"
                        fill={inCycle ? '#ffe4e6' : '#eff6ff'}
                        stroke={inCycle ? '#e11d48' : '#1e40af'}
                        strokeWidth="2.5"
                      />
                      <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0f172a">
                        {t.label}
                      </text>
                    </g>
                  );
                })}

                {/* Resource Nodes (Rectangles) */}
                {resources.map((r) => {
                  const pos = resPositions[r.id];
                  return (
                    <g key={r.id}>
                      <rect
                        x={pos.x - 34}
                        y={pos.y - 22}
                        width="68"
                        height="44"
                        rx="6"
                        fill="#f8fafc"
                        stroke="#0284c7"
                        strokeWidth="2.5"
                      />
                      <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0f172a">
                        {r.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Wait-For Graph & Detection vs Prevention */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">Wait-For Graph Edges</h3>
            {(dl.waitForGraph || []).length === 0 ? (
              <p className="text-xs text-slate-400">No wait-for dependencies.</p>
            ) : (
              <ul className="space-y-2 text-xs font-mono">
                {dl.waitForGraph.map((e, i) => (
                  <li key={i} className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                    {e.fromTxnCode} ──waits for──► {e.toTxnCode}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-2">
            <h3 className="text-xs font-bold uppercase text-navy-800 dark:text-sky-300 flex items-center gap-1.5">
              <Info className="w-4 h-4" /> Detection vs. Prevention
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <strong>Deadlock Detection (Used Here):</strong> Allows transactions to request locks freely, periodically checks the Wait-For Graph for cycles via DFS, and recovers by rolling back a victim transaction.
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <strong>Deadlock Prevention:</strong> Eliminates one of Coffman&apos;s 4 conditions upfront (e.g., Wait-Die / Wound-Wait timestamps or strict lock ordering) so cycles can never form.
            </p>
          </div>
        </div>
      </div>

      {/* Deadlock History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Deadlock Incident Log</h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[11px]">
            <tr>
              <th className="px-4 py-2.5">ID</th>
              <th className="px-4 py-2.5">Cycle</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Resolution Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(dl.history || []).length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-400">No deadlocks logged yet.</td></tr>
            ) : (
              dl.history.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2.5 font-mono">#{item.id}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-rose-700 dark:text-rose-300">{item.involvedTransactions}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={item.status} /></td>
                  <td className="px-4 py-2.5">{item.resolutionAction || 'Pending victim rollback'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

