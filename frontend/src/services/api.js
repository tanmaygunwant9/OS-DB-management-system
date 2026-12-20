import { supabase, key } from './supabase';

async function request(path, options = {}) {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) throw Error('Sign in again to continue.');
  const base = import.meta.env.VITE_SUPABASE_URL.trim().replace(/\/+$/, '');
  const response = await fetch(base + '/functions/v1/api' + path, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + session.access_token,
      apikey: key,
      'Content-Type': 'application/json'
    }
  });
  if (response.ok && path === '/reports/export') return response.text();
  const result = await response.json();
  if (!response.ok || result.success === false) {
    throw Error(result.error || result.message || 'Workspace request failed');
  }
  return result;
}

export const api = {
  restoreDemo: () => request("/simulation/restore-demo", { method: "POST" }),
  health: () => request("/health"),
  getSimulationStatus: () => request("/simulation/status"),
  startSimulation: () => request("/simulation/start", { method: "POST" }),
  pauseSimulation: () => request("/simulation/pause", { method: "POST" }),
  resumeSimulation: () => request("/simulation/resume", { method: "POST" }),
  resetSimulation: () => request("/simulation/reset", { method: "POST" }),
  stepSimulation: () => request("/simulation/step", { method: "POST" }),
  runScenario: (name) =>
    request(`/simulation/scenario/${name}`, { method: "POST" }),

  // Processes
  getProcesses: () => request("/processes"),
  getProcessLogs: (processId) =>
    request(`/processes/logs${processId ? `?processId=${processId}` : ""}`),
  createProcess: (payload) =>
    request("/processes", { method: "POST", body: JSON.stringify(payload) }),
  startProcess: (id) => request(`/processes/${id}/start`, { method: "POST" }),
  deleteProcess: (id) => request(`/processes/${id}`, { method: "DELETE" }),

  // CPU Scheduling
  simulateCpu: (payload) =>
    request("/cpu/simulate", { method: "POST", body: JSON.stringify(payload) }),
  getCpuResults: () => request("/cpu/results"),
  compareCpu: (payload) =>
    request("/cpu/compare", { method: "POST", body: JSON.stringify(payload) }),

  // Memory Management
  getMemoryStatus: () => request("/memory/status"),
  configureMemory: (payload) =>
    request("/memory/configure", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  allocateMemory: (payload) =>
    request("/memory/allocate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deallocateMemory: (payload) =>
    request("/memory/deallocate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Transactions
  getTransactions: () => request("/transactions"),
  getTransactionLogs: (txnId) =>
    request(`/transactions/logs${txnId ? `?transactionId=${txnId}` : ""}`),
  createTransaction: (payload) =>
    request("/transactions", { method: "POST", body: JSON.stringify(payload) }),
  executeTransaction: (id) =>
    request(`/transactions/${id}/execute`, { method: "POST" }),
  commitTransaction: (id) =>
    request(`/transactions/${id}/commit`, { method: "POST" }),
  rollbackTransaction: (id, reason) =>
    request(`/transactions/${id}/rollback`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),

  // Locks & Concurrency
  getLocks: () => request("/locks"),
  acquireLock: (payload) =>
    request("/locks/acquire", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  releaseLock: (payload) =>
    request("/locks/release", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getConcurrencyStatus: () => request("/concurrency/status"),
  runConcurrencyScenario: (mode) =>
    request("/concurrency/run-scenario", {
      method: "POST",
      body: JSON.stringify({ mode }),
    }),

  // Deadlocks
  getDeadlocks: () => request("/deadlocks"),
  detectDeadlocks: () => request("/deadlocks/detect", { method: "POST" }),
  resolveDeadlock: (victimTransactionId) =>
    request("/deadlocks/resolve", {
      method: "POST",
      body: JSON.stringify({ victimTransactionId }),
    }),
  simulateDeadlock: () => request("/deadlocks/simulate", { method: "POST" }),

  // Database Records
  getRecords: () => request("/records"),
  createRecord: (payload) =>
    request("/records", { method: "POST", body: JSON.stringify(payload) }),
  updateRecord: (id, payload) =>
    request(`/records/${id}`, { method: "PUT", body: JSON.stringify(payload) }),

  // Reports & Settings
  getReportSummary: () => request("/reports/summary"),
  getReportPerformance: () => request("/reports/performance"),
  exportReportCsv: () => request("/reports/export"),
  getSettings: () => request("/settings"),
  updateSettings: (payload) =>
    request("/settings", { method: "PUT", body: JSON.stringify(payload) }),
};
