import { SimulationEngine } from "./engine/SimulationEngine.js";
import { LockManager } from "./engine/lockManager.js";
import { dispatch } from "./routes.js";

function restore(data) {
  const engine=new SimulationEngine();
  const state=data.snapshot || {};
  for(const k of Object.keys(engine)) {
    if(Object.hasOwn(state,k) && k!=="command" && k!=="records")engine[k]=state[k];
  }
  engine.lastCpuResult=state.lastCpuResult??null;
  engine.lockManager=Object.assign(new LockManager(),state.lockManager || {});
  engine.sessionId=data.sessionId;
  engine.records=data.records;
  if(!state.localId){
    for(const rows of [engine.processes,engine.transactions,engine.processEvents,engine.transactionEvents,engine.deadlocks])
      for(const item of rows)engine.localId=Math.max(engine.localId,Number(item.id)+1);
  }
  return engine;
}

// One serial operation queue per signed-in user. A failed write discards its
// draft and forces a fresh cloud read before another action can run.
export function createWorkspace(rpc) {
  let current=null,tail=Promise.resolve();
  async function run(method,path,params={},body={}){
    if(!current)current=await rpc({});
    const action=method!=="GET" && path!=="/cpu/compare";
    const engine=restore(action?structuredClone(current):current);
    if(path==="/simulation/step" && engine.status==="RUNNING")throw Error("Pause before stepping");
    if(action && path==="/processes" && engine.processes.length>=100)throw Error("Reset before adding more processes");
    if(body.deltaValue!=null&&!Number.isFinite(+body.deltaValue))throw Error("Invalid amount");
    if(body.timeQuantum!=null&&(!Number.isInteger(+body.timeQuantum)||+body.timeQuantum<1))throw Error("Invalid time quantum");
    if(body.blocks && (!Array.isArray(body.blocks)||body.blocks.length>128||body.blocks.some(b=>!(+b.size>0))))throw Error("Invalid memory blocks");
    let result;
    if(path==="/simulation/tick"){
      if(engine.status!=="RUNNING")return {success:true,...engine.getFullStatus()};
      await engine.step();
      result={data:{success:true,...engine.getFullStatus()}};
    }else{
      result=await dispatch(engine,method,path,params,body);
    }
    if(action){
      const {records,command,...snapshot}=engine;
      let saved;
      try{
        saved=await rpc({p_revision:current.revision,p_snapshot:snapshot,p_command:command});
      }catch(e){
        current=null;
        throw Object.assign(new Error(e.message || 'Could not save simulation'),{storage:true});
      }
      current={...saved,records:saved.records||records,snapshot};
      engine.records=current.records;
      if(result.data?.session)result.data.records=engine.records;
      if(result.data?.state?.session)result.data.state.records=engine.records;
      if(command?.kind==="create"||command?.kind==="edit"){
        result.data.record=engine.records.find(r=>r.id===(saved.created||command.record));
      }
    }
    return structuredClone(result.data);
  }
  return (...args)=>{
    const op=tail.then(()=>run(...args));
    tail=op.catch(()=>{});
    return op;
  };
}
