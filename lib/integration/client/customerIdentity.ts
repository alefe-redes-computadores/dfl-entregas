import {Capacitor} from '@capacitor/core';
import {auth} from '@/lib/firebase';
import { clientCredentials } from '@/lib/native/client-credentials';
export type IdentityHistory={id:string;sourceName:string;targetName:string;deliveriesMoved:number;at:string;status:'merged'|'undone'};
export type IdentityRequest={action:'merge';sourceId:string;targetId:string;automatic:boolean}|{action:'check';sourceId:string;targetId:string}|{action:'undo';id:string}|{action:'history'}|{action:'dismiss';keys:string[]};
export async function customerIdentityRequest(input:IdentityRequest):Promise<{deliveriesMoved?:number;history?:IdentityHistory[];dismissed?:string[];id?:string;blocks?:{code:string;message:string}[];reversible?:boolean;sourceLinked?:boolean;targetLinked?:boolean;sourceSystems?:string[];targetSystems?:string[]}>{
 const user=auth.currentUser;if(!user)throw Error('Sessão indisponível.');
 const base=(process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN?.trim()||'https://dfl-entregas.vercel.app').replace(/\/+$/,'');
 const url=(Capacitor.isNativePlatform()?base:'')+'/api/integration/customer-identity';
 const token=await user.getIdToken();
 const response=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(input),cache:'no-store',credentials:clientCredentials(),signal:AbortSignal.timeout(30000)});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data?.ok)throw Error(data?.message||'Não foi possível confirmar a operação de identidade.');
 return data;
}
