import 'server-only';
import {parseSiteReceipt,type SharedHealthResult} from '../../operation/live-health';
import { refusedByIsolation } from '@/lib/environment-isolation';
// Fixed pact destination. No user-controlled URL, redirect, publisher secret or browser access.
const TARGET='https://dafamilialanches.com.br/api/internal/live-health/read';
const LIMIT=32_768,CACHE_MS=30_000;
let cached:{at:number;value:SharedHealthResult}|null=null;
let flight:Promise<SharedHealthResult>|null=null;
async function boundedText(response:Response):Promise<string>{
 const reader=response.body?.getReader();if(!reader)throw Error('Unavailable');
 const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT)throw Error('Unavailable');text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function readSharedLiveHealth():Promise<SharedHealthResult>{
 const secret=process.env.DFL_LIVE_HEALTH_ENTREGAS_READ_SECRET||'';
 if(!/^[a-f0-9]{64}$/.test(secret))return {status:'not_configured'};
 const now=Date.now();
 if(cached&&now>=cached.at&&now-cached.at<CACHE_MS)return cached.value;
 if(flight)return flight;
 const work=(async():Promise<SharedHealthResult>=>{
  try{
   if(refusedByIsolation(TARGET))throw new Error('ISOLATED_ENVIRONMENT');
   const response=await fetch(TARGET,{method:'GET',headers:{authorization:'Bearer '+secret,accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!response.ok||!(response.headers.get('content-type')||'').toLowerCase().includes('application/json'))return {status:'unavailable'};
   const raw:unknown=JSON.parse(await boundedText(response)),receipt=parseSiteReceipt(raw,Date.now());
   return receipt?{status:'ok',receipt}:{status:'unavailable'};
  }catch{return {status:'unavailable'};}
 })();
 flight=work.then(value=>{cached={at:Date.now(),value};return value;}).finally(()=>{flight=null;});
 return flight;
}
