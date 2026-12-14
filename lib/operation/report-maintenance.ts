/** A transport timeout is not a failed or successful server execution. */
export const REPORT_READ_TIMEOUT_MS=15000;
export const REPORT_WRITE_TIMEOUT_MS=65000;
export type ManualReportEvidence={
 lastManualRunId?:string|null;lastManualStatus?:string|null;lastManualProcessed?:number|null;
 manualRunningUntil?:string|null;lastManualAt?:string|null;
};
export function manualReportRunning(state:ManualReportEvidence|null,now=Date.now()){
 return state?.lastManualStatus==='running'&&Number.isFinite(Date.parse(state.manualRunningUntil||''))&&Date.parse(state.manualRunningUntil||'')>now;
}
export function manualReportOutcome(state:ManualReportEvidence|null,operationId:string,now=Date.now()){
 if(!state||state.lastManualRunId!==operationId)return 'unknown' as const;
 if(state.lastManualStatus==='success'&&typeof state.lastManualProcessed==='number'&&Number.isSafeInteger(state.lastManualProcessed)&&state.lastManualProcessed>=0&&Number.isFinite(Date.parse(state.lastManualAt||'')))return 'success' as const;
 if(state.lastManualStatus==='error'||state.lastManualStatus==='quota')return 'failed' as const;
 if(manualReportRunning(state,now))return 'running' as const;
 return 'unknown' as const;
}
