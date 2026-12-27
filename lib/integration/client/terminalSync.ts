import {auth,db} from '@/lib/firebase';
import {doc,getDocFromServer} from 'firebase/firestore';
import {useAppStore} from '@/store/useAppStore';
import {routeKickUrl} from './routeKick';
import {isSuperadminUid} from '@/lib/access/roles';
import { clientCredentials } from '@/lib/native/client-credentials';
export async function retryTerminalSync(id:string,completedAt:string){
 const user=auth.currentUser;if(!user||!isSuperadminUid(user.uid)||useAppStore.getState().user?.uid!==user.uid)throw new Error('Sessão indisponível');
 const token=await user.getIdToken();if(auth.currentUser!==user||useAppStore.getState().user?.uid!==user.uid)throw new Error('Sessão alterada');const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),35000);
 try{const response=await fetch(routeKickUrl().replace(/route-kick$/,'terminal-sync'),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({id,completedAt}),signal:controller.signal,cache:'no-store',redirect:'error',credentials:clientCredentials()});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'Falha na consulta');if(auth.currentUser!==user||useAppStore.getState().user?.uid!==user.uid)throw new Error('Sessão alterada');
 if(!['resolved','changed','blocked','pending'].includes(result.status)||typeof result.message!=='string')throw new Error('Resultado não confirmado');
 return result as {status:string;message:string};}finally{clearTimeout(timer);}
}

/** Old ACKs may predate the incremental cursor. Read only this exact document. */
export async function refreshTerminalProjection(id:string,completedAt:string){
 const user=auth.currentUser,uid=user?.uid;if(!uid||!isSuperadminUid(uid)||useAppStore.getState().user?.uid!==uid)throw new Error('Sessão indisponível');
 const snap=await getDocFromServer(doc(db,'deliveries',id));const remote=snap.data();
 if(auth.currentUser!==user||useAppStore.getState().user?.uid!==uid)throw new Error('Sessão alterada');
 if(!remote||remote.completed!==true||remote.completed_at!==completedAt||remote.source_system!=='dfl_site'||remote.site_completion_sync_pending!==false)throw new Error('A confirmação ainda não apareceu no registro remoto.');
 let applied=false;
 useAppStore.setState(state=>{if(state.user?.uid!==uid)return state;const delivery=state.deliveries.find(d=>d.id===id);if(!delivery||delivery.completed!==true||delivery.completed_at!==completedAt||delivery.external_order_id!==remote.external_order_id||delivery.source_system!=='dfl_site')return state;applied=true;return {deliveries:state.deliveries.map(d=>d.id===id?{...d,site_completion_sync_pending:false,site_completion_synced_at:remote.site_completion_synced_at}:d)};});
 if(!applied)throw new Error('A revisão local mudou antes da confirmação.');
}
