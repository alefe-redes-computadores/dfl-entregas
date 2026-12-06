import {auth,db} from '@/lib/firebase';
import {doc,getDocFromServer} from 'firebase/firestore';
import {useAppStore} from '@/store/useAppStore';
import {routeKickUrl} from './routeKick';
export async function retryTerminalSync(id:string,completedAt:string){
 const user=auth.currentUser;if(!user)throw new Error('Sessão indisponível');
 const token=await user.getIdToken();const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),35000);
 try{const response=await fetch(routeKickUrl().replace(/route-kick$/,'terminal-sync'),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({id,completedAt}),signal:controller.signal,cache:'no-store'});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'Falha na consulta');if(auth.currentUser?.uid!==user.uid)throw new Error('Sessão alterada');
 return result as {status:string;message:string};}finally{clearTimeout(timer);}
}

/** Old ACKs may predate the incremental cursor. Read only this exact document. */
export async function refreshTerminalProjection(id:string,completedAt:string){
 const uid=auth.currentUser?.uid;if(!uid)throw new Error('Sessão indisponível');
 const snap=await getDocFromServer(doc(db,'deliveries',id));const remote=snap.data();
 if(auth.currentUser?.uid!==uid||useAppStore.getState().user?.uid!==uid)throw new Error('Sessão alterada');
 if(!remote||remote.completed!==true||remote.completed_at!==completedAt||remote.source_system!=='dfl_site'||remote.site_completion_sync_pending!==false)throw new Error('A confirmação ainda não apareceu no registro remoto.');
 useAppStore.setState(state=>({deliveries:state.deliveries.map(d=>d.id===id&&d.completed===true&&d.completed_at===completedAt&&d.external_order_id===remote.external_order_id&&d.source_system==='dfl_site'?{...d,site_completion_sync_pending:false,site_completion_synced_at:remote.site_completion_synced_at}:d)}));
}
