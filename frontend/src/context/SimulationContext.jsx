import {supabase} from '../services/supabase';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const SimulationContext = createContext(null);

const DEFAULT_STATE = {
  session: {
    id: 1,
    status: 'IDLE',
    cpuAlgorithm: 'FCFS',
    timeQuantum: 2,
    memoryStrategy: 'FIRST_FIT',
    totalMemory: 1024,
    tickIntervalMs: 1000,
    tickCount: 0
  },
  metrics: {
    totalProcesses: 0,
    runningProcesses: 0,
    waitingProcesses: 0,
    completedProcesses: 0,
    cpuUtilization: 0,
    memoryUtilization: 0,
    activeTransactions: 0,
    committedTransactions: 0,
    rolledBackTransactions: 0,
    activeLocks: 0
  },
  processes: [],
  memory: {
    strategy: 'FIRST_FIT',
    totalMemory: 1024,
    reservedMemory: 128,
    allocatedMemory: 0,
    freeMemory: 896,
    usedMemory: 128,
    utilizationPercent: 12.5,
    internalFragmentation: 0,
    externalFragmentationBytes: 0,
    largestFreeBlock: 0,
    blocks: []
  },
  transactions: [],
  locks: [],
  records: [],
  deadlock: {
    hasDeadlock: false,
    cycles: [],
    involvedTransactions: [],
    suggestedVictim: null,
    waitForGraph: [],
    rag: { transactions: [], resources: [], allocationEdges: [], requestEdges: [] },
    history: []
  },
  cpuHistory: [],
  memoryHistory: [],
  ganttTimeline: [],
  activityLogs: [],
  lastCpuResult: null
};

export function SimulationProvider({ children, user }) {
  const [simState, setSimState] = useState(DEFAULT_STATE);
  const [dbConnected, setDbConnected] = useState(true);
  const [errorBanner, setErrorBanner] = useState(null);
  const [toast, setToast] = useState(null);
  const [darkMode, setDarkMode] = useState(() => (localStorage.getItem('osdb_theme') ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('osdb_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('osdb_theme', 'light');
    }
  }, [darkMode]);

  const notify = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3800 ? null : prev));
    }, 4000);
  }, []);

  const revision = React.useRef(0);
  const busy = React.useRef(false);
  const halted = React.useRef(false);
  const reading = React.useRef(false);
  const refreshState = useCallback(async (tick=false) => {
    if (reading.current || halted.current) return;
    reading.current=true;
    try {
      const current=++revision.current;
      const data = tick===true ? await api.tick() : await api.getSimulationStatus();
      if(current!==revision.current)return;
      if (!data || !data.session || !Array.isArray(data.processes)) {
        throw new Error('Invalid response. Check the Supabase API deployment.');
      }
      setSimState(data);
      setDbConnected(true);
      setErrorBanner(null);
    } catch (err) {
      halted.current=true;
      setDbConnected(false);
      setErrorBanner(err.message);
    } finally {
      reading.current=false;
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    if(simState.session?.status!=='RUNNING') return;
    let active=true, timer;
    const poll=async()=>{
      if(halted.current)return;
      if (!document.hidden && !busy.current) await refreshState(true);
      if(active && !halted.current)timer=setTimeout(poll,delay);
    };
    const delay=Math.max(250,simState.session.tickIntervalMs || 1000);
    timer=setTimeout(poll,delay);
    return ()=>{active=false;clearTimeout(timer)};
  },[simState.session?.status,simState.session?.tickIntervalMs,refreshState,errorBanner]);

  const runAction = useCallback(async (fn, successMsg = null) => {
    if(busy.current) {
      notify('Please wait for the current operation to finish.', 'info');
      return;
    }
    busy.current=true;
    try {
      revision.current++;
      const res = await fn();
      halted.current=false;
      setDbConnected(true);
      setErrorBanner(null);
      revision.current++;
      if (res && res.session) {
        setSimState(res);
      } else if (res && res.state && res.state.session) {
        setSimState(res.state);
      } else {
        await refreshState();
      }
      if (successMsg) notify(successMsg, 'success');
      return res;
    } catch (err) {
      notify(err.message, 'error');
      if(err.storage) {
        halted.current=true;
        setDbConnected(false);
        setErrorBanner(err.message);
        return;
      }
      throw err;
    } finally {
      busy.current=false;
    }
  }, [notify, refreshState]);

  const logoutUser = async () => {
    const {error}=await supabase.auth.signOut({scope:'local'});
    if(error)notify(error.message,'error');
  };

  return (
    <SimulationContext.Provider
      value={{
        simState,
        dbConnected,
        errorBanner,
        toast,
        darkMode,
        setDarkMode,
        user,

        logoutUser,
        notify,
        refreshState,
        runAction
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
}

export function useSimulation() {
  return useContext(SimulationContext);
}

