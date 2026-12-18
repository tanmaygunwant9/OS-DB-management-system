/**
 * CPU Scheduling Algorithms Engine
 * Supports: FCFS, SJF (Non-preemptive), SRTF (Preemptive SJF), Round Robin (RR), Priority (Non-preemptive)
 */

function normalizeProcesses(processes) {
  return processes
    .map((p, idx) => ({
      id: p.id ?? idx + 1,
      pidCode: p.pidCode || p.pid_code || `P${p.id ?? idx + 1}`,
      name: p.name || `Process ${idx + 1}`,
      arrivalTime: Math.max(0, Number(p.arrivalTime ?? p.arrival_time ?? 0)),
      burstTime: Math.max(1, Number(p.burstTime ?? p.burst_time ?? 1)),
      priority: Number(p.priority ?? 1),
    }))
    .sort((a, b) => a.arrivalTime - b.arrivalTime || a.id - b.id);
}

function mergeGanttSegments(segments) {
  if (segments.length === 0) return [];
  const merged = [{ ...segments[0] }];
  for (let i = 1; i < segments.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = segments[i];
    if (
      prev.pidCode === curr.pidCode && prev.isIdle === curr.isIdle &&
      prev.end === curr.start
    ) {
      prev.end = curr.end;
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function computeSummary(processMetrics, ganttChart) {
  const count = processMetrics.length;
  if (count === 0) {
    return {
      avgWaitingTime: 0,
      avgTurnaroundTime: 0,
      avgResponseTime: 0,
      cpuUtilization: 0,
      totalMakespan: 0,
      throughput: 0,
    };
  }

  const totalWaiting = processMetrics.reduce(
    (sum, p) => sum + p.waitingTime,
    0,
  );
  const totalTurnaround = processMetrics.reduce(
    (sum, p) => sum + p.turnaroundTime,
    0,
  );
  const totalResponse = processMetrics.reduce(
    (sum, p) => sum + p.responseTime,
    0,
  );
  const totalBurst = processMetrics.reduce((sum, p) => sum + p.burstTime, 0);

  const minStart = ganttChart.length > 0 ? ganttChart[0].start : 0;
  const maxEnd = ganttChart.length > 0
    ? ganttChart[ganttChart.length - 1].end
    : 0;
  const makespan = Math.max(1, maxEnd - minStart);

  return {
    avgWaitingTime: Number((totalWaiting / count).toFixed(2)),
    avgTurnaroundTime: Number((totalTurnaround / count).toFixed(2)),
    avgResponseTime: Number((totalResponse / count).toFixed(2)),
    cpuUtilization: Number(
      Math.min(100, (totalBurst / makespan) * 100).toFixed(2),
    ),
    totalMakespan: maxEnd - minStart,
    throughput: Number((count / makespan).toFixed(3)),
  };
}

function runFCFS(list) {
  let time = 0;
  const gantt = [];
  const metrics = [];

  for (const proc of list) {
    if (time < proc.arrivalTime) {
      gantt.push({
        pidCode: "IDLE",
        name: "CPU Idle",
        start: time,
        end: proc.arrivalTime,
        isIdle: true,
      });
      time = proc.arrivalTime;
    }
    const startTime = time;
    const completionTime = startTime + proc.burstTime;
    const turnaroundTime = completionTime - proc.arrivalTime;
    const waitingTime = turnaroundTime - proc.burstTime;
    const responseTime = startTime - proc.arrivalTime;

    gantt.push({
      id: proc.id,
      pidCode: proc.pidCode,
      name: proc.name,
      start: startTime,
      end: completionTime,
      isIdle: false,
    });

    metrics.push({
      ...proc,
      startTime,
      completionTime,
      turnaroundTime,
      waitingTime,
      responseTime,
    });
    time = completionTime;
  }

  return { gantt, metrics };
}

function runNonPreemptiveSelection(list, comparator) {
  let time = 0;
  const completed = new Set();
  const gantt = [];
  const metrics = [];

  while (completed.size < list.length) {
    const ready = list.filter((p) =>
      !completed.has(p.id) && p.arrivalTime <= time
    );
    if (ready.length === 0) {
      const nextArrival = Math.min(
        ...list.filter((p) => !completed.has(p.id)).map((p) => p.arrivalTime),
      );
      gantt.push({
        pidCode: "IDLE",
        name: "CPU Idle",
        start: time,
        end: nextArrival,
        isIdle: true,
      });
      time = nextArrival;
      continue;
    }

    ready.sort(comparator);
    const proc = ready[0];
    const startTime = time;
    const completionTime = startTime + proc.burstTime;
    const turnaroundTime = completionTime - proc.arrivalTime;
    const waitingTime = turnaroundTime - proc.burstTime;
    const responseTime = startTime - proc.arrivalTime;

    gantt.push({
      id: proc.id,
      pidCode: proc.pidCode,
      name: proc.name,
      start: startTime,
      end: completionTime,
      isIdle: false,
    });

    metrics.push({
      ...proc,
      startTime,
      completionTime,
      turnaroundTime,
      waitingTime,
      responseTime,
    });

    completed.add(proc.id);
    time = completionTime;
  }

  metrics.sort((a, b) => a.arrivalTime - b.arrivalTime || a.id - b.id);
  return { gantt, metrics };
}

function runSRTF(list) {
  const state = list.map((p) => ({
    ...p,
    remaining: p.burstTime,
    firstStart: null,
    completionTime: 0,
  }));

  let time = 0;
  let completedCount = 0;
  const gantt = [];

  while (completedCount < state.length) {
    const ready = state.filter((p) => p.remaining > 0 && p.arrivalTime <= time);
    if (ready.length === 0) {
      const nextArrival = Math.min(
        ...state.filter((p) => p.remaining > 0).map((p) => p.arrivalTime),
      );
      gantt.push({
        pidCode: "IDLE",
        name: "CPU Idle",
        start: time,
        end: nextArrival,
        isIdle: true,
      });
      time = nextArrival;
      continue;
    }

    ready.sort((a, b) =>
      a.remaining - b.remaining || a.arrivalTime - b.arrivalTime || a.id - b.id
    );
    const current = ready[0];
    // The shortest remaining job cannot be preempted before a new arrival.
    const next = state.find((p) => p.arrivalTime > time);
    const duration = Math.min(
      current.remaining,
      next ? next.arrivalTime - time : Infinity,
    );

    if (current.firstStart === null) {
      current.firstStart = time;
    }

    gantt.push({
      id: current.id,
      pidCode: current.pidCode,
      name: current.name,
      start: time,
      end: time + duration,
      isIdle: false,
    });

    current.remaining -= duration;
    time += duration;

    if (current.remaining === 0) {
      current.completionTime = time;
      completedCount += 1;
    }
  }

  const metrics = state.map((p) => {
    const turnaroundTime = p.completionTime - p.arrivalTime;
    const waitingTime = turnaroundTime - p.burstTime;
    const responseTime = p.firstStart - p.arrivalTime;
    return {
      id: p.id,
      pidCode: p.pidCode,
      name: p.name,
      arrivalTime: p.arrivalTime,
      burstTime: p.burstTime,
      priority: p.priority,
      startTime: p.firstStart,
      completionTime: p.completionTime,
      turnaroundTime,
      waitingTime,
      responseTime,
    };
  });

  return { gantt: mergeGanttSegments(gantt), metrics };
}

function runRoundRobin(list, quantum = 2) {
  const q = Math.max(1, Number(quantum) || 2);
  const state = list.map((p) => ({
    ...p,
    remaining: p.burstTime,
    firstStart: null,
    completionTime: 0,
  }));

  const queue = [];
  const gantt = [];
  let time = 0;
  let completedCount = 0;

  // Normalized processes are sorted by arrival time. Visit each once.
  let cursor = 0;
  const enqueueArrivals = (upToTime) => {
    while (cursor < state.length && state[cursor].arrivalTime <= upToTime) {
      queue.push(state[cursor++]);
    }
  };

  enqueueArrivals(0);

  while (completedCount < state.length) {
    if (queue.length === 0) {
      const nextArrival = Math.min(
        ...state.filter((p) => p.remaining > 0).map((p) => p.arrivalTime),
      );
      gantt.push({
        pidCode: "IDLE",
        name: "CPU Idle",
        start: time,
        end: nextArrival,
        isIdle: true,
      });
      time = nextArrival;
      enqueueArrivals(time);
      continue;
    }

    const current = queue.shift();
    if (current.firstStart === null) {
      current.firstStart = time;
    }

    const slice = Math.min(q, current.remaining);
    const start = time;
    const end = time + slice;

    gantt.push({
      id: current.id,
      pidCode: current.pidCode,
      name: current.name,
      start,
      end,
      isIdle: false,
    });

    current.remaining -= slice;
    time = end;

    // Enqueue processes that arrived while this quantum executed before re-queueing current
    enqueueArrivals(time);

    if (current.remaining === 0) {
      current.completionTime = time;
      completedCount += 1;
    } else {
      queue.push(current);
    }
  }

  const metrics = state.map((p) => {
    const turnaroundTime = p.completionTime - p.arrivalTime;
    const waitingTime = turnaroundTime - p.burstTime;
    const responseTime = p.firstStart - p.arrivalTime;
    return {
      id: p.id,
      pidCode: p.pidCode,
      name: p.name,
      arrivalTime: p.arrivalTime,
      burstTime: p.burstTime,
      priority: p.priority,
      startTime: p.firstStart,
      completionTime: p.completionTime,
      turnaroundTime,
      waitingTime,
      responseTime,
    };
  });

  return { gantt: mergeGanttSegments(gantt), metrics };
}

function simulateCpuScheduling(
  rawProcesses,
  algorithm = "FCFS",
  timeQuantum = 2,
) {
  const list = normalizeProcesses(rawProcesses);
  if (new Set(list.map((p) => p.id)).size !== list.length) {
    throw new Error("Process IDs must be unique");
  }
  if (
    list.some((p) =>
      !Number.isSafeInteger(p.burstTime) || !Number.isSafeInteger(p.arrivalTime)
    )
  ) {
    throw new Error("Process arrival and burst times must be integers");
  }
  const algo = String(algorithm || "FCFS").toUpperCase();

  let result;
  switch (algo) {
    case "FCFS":
      result = runFCFS(list);
      break;
    case "SJF":
      result = runNonPreemptiveSelection(
        list,
        (a, b) =>
          a.burstTime - b.burstTime || a.arrivalTime - b.arrivalTime ||
          a.id - b.id,
      );
      break;
    case "SRTF":
      result = runSRTF(list);
      break;
    case "RR":
      result = runRoundRobin(list, timeQuantum);
      break;
    case "PRIORITY":
      result = runNonPreemptiveSelection(
        list,
        (a, b) =>
          a.priority - b.priority || a.arrivalTime - b.arrivalTime ||
          a.id - b.id,
      );
      break;
    default:
      throw new Error(`Unsupported CPU scheduling algorithm: ${algorithm}`);
  }

  const summary = computeSummary(result.metrics, result.gantt);
  return {
    algorithm: algo,
    timeQuantum: algo === "RR" ? Math.max(1, Number(timeQuantum) || 2) : null,
    ganttChart: result.gantt,
    processMetrics: result.metrics,
    summary,
  };
}

function compareAllAlgorithms(rawProcesses, timeQuantum = 2) {
  const algorithms = ["FCFS", "SJF", "SRTF", "RR", "PRIORITY"];
  return algorithms.map((algo) => {
    const res = simulateCpuScheduling(rawProcesses, algo, timeQuantum);
    return {
      algorithm: algo,
      ...res.summary,
    };
  });
}

export { compareAllAlgorithms, simulateCpuScheduling };
