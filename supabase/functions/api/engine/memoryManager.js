/**
 * Memory Management Engine
 * Implements First Fit, Best Fit, and Worst Fit strategies over memory blocks.
 * Tracks internal fragmentation (blockSize - requestedSize) and external fragmentation.
 */

function createDefaultBlocks(totalMemory = 1024) {
  const total = Math.max(256, Number(totalMemory) || 1024);
  const reservedSize = Math.min(128, Math.floor(total * 0.125));
  const usable = total - reservedSize;

  // Divide usable memory into distinct realistic partitions so First/Best/Worst Fit behave visibly differently
  const p1 = Math.floor(usable * 0.25);
  const p2 = Math.floor(usable * 0.35);
  const p3 = Math.floor(usable * 0.15);
  const p4 = usable - p1 - p2 - p3;

  const sizes = [
    { size: reservedSize, status: "RESERVED" },
    { size: p1, status: "FREE" },
    { size: p2, status: "FREE" },
    { size: p3, status: "FREE" },
    { size: p4, status: "FREE" },
  ];

  let cursor = 0;
  return sizes.map((item, idx) => {
    const block = {
      blockIndex: idx,
      startAddress: cursor,
      size: item.size,
      requestedSize: item.status === "RESERVED" ? item.size : 0,
      status: item.status,
      processId: null,
    };
    cursor += item.size;
    return block;
  });
}

function selectCandidateBlock(
  freeBlocks,
  requestedSize,
  strategy = "FIRST_FIT",
) {
  const candidates = freeBlocks.filter((b) => b.size >= requestedSize);
  if (candidates.length === 0) return null;

  const mode = String(strategy || "FIRST_FIT").toUpperCase();
  if (mode === "FIRST_FIT") {
    return [...candidates].sort((a, b) => a.startAddress - b.startAddress)[0];
  }
  if (mode === "BEST_FIT") {
    return [...candidates].sort((a, b) =>
      a.size - b.size || a.startAddress - b.startAddress
    )[0];
  }
  if (mode === "WORST_FIT") {
    return [...candidates].sort((a, b) =>
      b.size - a.size || a.startAddress - b.startAddress
    )[0];
  }
  throw new Error(`Unsupported memory allocation strategy: ${strategy}`);
}

function allocateMemory(
  blocks,
  processId,
  requestedSize,
  strategy = "FIRST_FIT",
) {
  const sizeNeeded = Number(requestedSize);
  if (!Number.isFinite(sizeNeeded) || sizeNeeded <= 0) {
    return {
      success: false,
      reason: "INVALID_SIZE",
      message: "Requested memory must be positive.",
    };
  }

  // Check if already allocated to this process
  const existing = blocks.find((b) =>
    b.status === "ALLOCATED" && b.processId === processId
  );
  if (existing) {
    return {
      success: true,
      alreadyAllocated: true,
      allocatedBlock: existing,
      internalFragmentation: existing.size - existing.requestedSize,
    };
  }

  const freeBlocks = blocks.filter((b) => b.status === "FREE");
  const totalFree = freeBlocks.reduce((sum, b) => sum + b.size, 0);
  const chosen = selectCandidateBlock(freeBlocks, sizeNeeded, strategy);

  if (!chosen) {
    const externalFragmentation = totalFree >= sizeNeeded;
    return {
      success: false,
      reason: externalFragmentation
        ? "EXTERNAL_FRAGMENTATION"
        : "INSUFFICIENT_MEMORY",
      externalFragmentation,
      totalFree,
      requestedSize: sizeNeeded,
      message: externalFragmentation
        ? `External fragmentation detected: ${totalFree} MB free across disjoint blocks, but no single block >= ${sizeNeeded} MB.`
        : `Insufficient memory: requested ${sizeNeeded} MB, only ${totalFree} MB free.`,
    };
  }

  chosen.status = "ALLOCATED";
  chosen.processId = processId;
  chosen.requestedSize = sizeNeeded;

  return {
    success: true,
    allocatedBlock: chosen,
    internalFragmentation: chosen.size - sizeNeeded,
  };
}

function deallocateMemory(blocks, processId) {
  let freedBytes = 0;
  let releasedCount = 0;
  for (const block of blocks) {
    if (block.status === "ALLOCATED" && block.processId === processId) {
      freedBytes += block.size;
      block.status = "FREE";
      block.processId = null;
      block.requestedSize = 0;
      releasedCount += 1;
    }
  }
  return { releasedCount, freedBytes };
}

function computeMemoryStats(blocks) {
  const totalMemory = blocks.reduce((sum, b) => sum + b.size, 0);
  const reservedMemory = blocks.filter((b) => b.status === "RESERVED").reduce(
    (sum, b) => sum + b.size,
    0,
  );
  const allocatedBlockMemory = blocks.filter((b) => b.status === "ALLOCATED")
    .reduce((sum, b) => sum + b.size, 0);
  const requestedActiveMemory = blocks.filter((b) => b.status === "ALLOCATED")
    .reduce((sum, b) => sum + b.requestedSize, 0);
  const freeMemory = blocks.filter((b) => b.status === "FREE").reduce(
    (sum, b) => sum + b.size,
    0,
  );
  const internalFragmentation = Math.max(
    0,
    allocatedBlockMemory - requestedActiveMemory,
  );

  const largestFreeBlock = blocks
    .filter((b) => b.status === "FREE")
    .reduce((max, b) => Math.max(max, b.size), 0);

  const externalFragmentationBytes = freeMemory > largestFreeBlock
    ? freeMemory - largestFreeBlock
    : 0;
  const usedMemory = allocatedBlockMemory + reservedMemory;
  const utilizationPercent = totalMemory > 0
    ? Number(((usedMemory / totalMemory) * 100).toFixed(2))
    : 0;

  return {
    totalMemory,
    reservedMemory,
    allocatedMemory: allocatedBlockMemory,
    requestedActiveMemory,
    freeMemory,
    usedMemory,
    utilizationPercent,
    internalFragmentation,
    largestFreeBlock,
    externalFragmentationBytes,
  };
}

export {
  allocateMemory,
  computeMemoryStats,
  createDefaultBlocks,
  deallocateMemory,
};
