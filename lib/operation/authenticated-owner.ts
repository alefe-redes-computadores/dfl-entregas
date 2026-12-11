import {auth} from '@/lib/firebase';
/** Read only the authenticated Firebase principal; never a token or credential. */
export function firebaseAuthenticatedUid():string|undefined{
 return auth.currentUser?.uid;
}
