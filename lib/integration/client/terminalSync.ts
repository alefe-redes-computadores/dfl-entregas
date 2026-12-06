import {auth} from '@/lib/firebase';
import {routeKickUrl} from './routeKick';
export async function retryTerminalSync(id:string,completedAt:string){
 const user=auth.currentUser;if(!user)throw new Error('Sessão indisponível');
 const token=await user.getIdToken();const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),35000);
 try{const response=await fetch(routeKickUrl().replace(/route-kick$/,'terminal-sync'),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({id,completedAt}),signal:controller.signal,cache:'no-store'});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'Falha na consulta');if(auth.currentUser?.uid!==user.uid)throw new Error('Sessão alterada');
 return result as {status:string;message:string};}finally{clearTimeout(timer);}
}
