import {supabase} from './supabase';
import {createWorkspace} from '../simulation/workspace';

let workspace, owner;
supabase?.auth.onAuthStateChange((event,session)=>{
  if(session?.user?.id!==owner){ workspace=null;owner=null; }
});

async function request(path,options={}){
  const {data:{session},error}=await supabase.auth.getSession();
  if(error||!session)throw Error('Sign in again to continue.');
  if(!workspace||owner!==session.user.id){
    owner=session.user.id;
    const user=owner;
    workspace=createWorkspace(async args=>{
      if(owner!==user)throw Error('Account changed. Reload.');
      const {data,error}=await supabase.rpc('osdb_workspace_v3',args);
      if(error){
        if(error.code==='PGRST202')throw Error('Install the workspace RPC in Supabase before using this build.');
        throw Error(error.message);
      }
      if(!data||data.owner!==user)throw Error('Unexpected workspace owner. Please sign in again.');
      return data;
    });
  }
  const [route,query]=path.split('?');
  return workspace(options.method||'GET',route,Object.fromEntries(new URLSearchParams(query)),options.body?JSON.parse(options.body):{});
}

export const api = {
  tick:()=>request("/simulation/tick",{method:"POST"}),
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
