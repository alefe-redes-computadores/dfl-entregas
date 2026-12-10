'use client';
import {auth,db} from '@/lib/firebase';
import {isSuperadminUid} from '@/lib/access/roles';
import {createPlaceRepository} from '@/lib/customer-places-store';
import {useAppStore} from '@/store/useAppStore';
export function ownerPlaceRepository(uid:string){
 return createPlaceRepository(db,()=>{
  if(!isSuperadminUid(uid)||auth.currentUser?.uid!==uid||useAppStore.getState().user?.uid!==uid)throw Error('Conta não autorizada ou sessão alterada. Reabra a ficha.');
 });
}
