'use client';

import { create } from 'zustand';
import { doc, getDocFromServer, runTransaction } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { isSuperadminUid } from '@/lib/access/roles';
import { normalizeOwnerProfile, validProfilePhoto, type OwnerProfile } from '@/lib/operation/owner-profile';

type Patch = { linkedMemberId?: string | null; photoData?: string | null };
type ProfileState = { uid: string | null; profile: OwnerProfile | null; status: 'idle' | 'loading' | 'ready' | 'error'; saving: boolean; load: (uid?: string | null) => Promise<void>; save: (patch: Patch) => Promise<void> };
let readSequence = 0;
const authenticatedOwner = (uid?: string | null) => Boolean(uid && isSuperadminUid(uid) && auth.currentUser?.uid === uid);
const empty = { uid: null, profile: null, status: 'idle' as const, saving: false };
const ref = () => doc(db, 'store', 'owner_profile');
export const useOwnerProfile = create<ProfileState>((set,get) => ({
  ...empty,
  load: async uid => {
    if (!authenticatedOwner(uid)) { readSequence++; set(empty); return; }
    if (get().saving || (get().uid === uid && get().status === 'loading')) return;
    const seq = ++readSequence;
    set({ uid: uid!, profile: get().uid === uid ? get().profile : null, status: 'loading' });
    try {
      const snap = await getDocFromServer(ref());
      if (seq !== readSequence || !authenticatedOwner(uid)) return;
      const profile = snap.exists() ? normalizeOwnerProfile(snap.data(), uid!) : null;
      if (snap.exists() && !profile) throw Error('Identidade visual incompatível.');
      set({ profile, status: 'ready' });
    } catch { if (seq === readSequence && authenticatedOwner(uid)) set({status:'error'}); }
  },
  save: async patch => {
    const state = get(), uid = state.uid;
    if (!uid || !authenticatedOwner(uid) || state.status !== 'ready' || state.saving) throw Error('Perfil indisponível; atualize a operação.');
    if (patch.photoData !== undefined && patch.photoData !== null && !validProfilePhoto(patch.photoData)) throw Error('Imagem de perfil inválida.');
    if (patch.linkedMemberId != null && (!patch.linkedMemberId || patch.linkedMemberId.includes('/') || patch.linkedMemberId.length > 160)) throw Error('Integrante inválido.');
    readSequence++; set({saving:true});
    try {
      const profile = await runTransaction(db, async tx => {
        const snap = await tx.get(ref());
        const previous = snap.exists() ? normalizeOwnerProfile(snap.data(), uid) : null;
        if (snap.exists() && !previous) throw Error('Identidade visual incompatível.');
        if ((previous?.revision ?? 0) !== (state.profile?.revision ?? 0)) throw Error('Perfil alterado em outro aparelho; atualize antes de salvar.');
        const memberId = patch.linkedMemberId !== undefined ? patch.linkedMemberId : previous?.linkedMemberId ?? null;
        if (patch.linkedMemberId && memberId) {
          const member = await tx.get(doc(db,'team_members',memberId));
          if (!member.exists() || member.data().active !== true || member.data().id !== memberId) throw Error('Selecione um integrante ativo.');
        }
        if (!authenticatedOwner(uid)) throw Error('Sessão alterada.');
        const next: OwnerProfile = {uid, linkedMemberId:memberId, photoData:patch.photoData !== undefined ? patch.photoData : previous?.photoData ?? null, revision:(previous?.revision ?? 0)+1};
        tx.set(ref(),next); return next;
      });
      if (authenticatedOwner(uid) && get().uid === uid) set({profile});
    } finally { if (get().uid === uid) set({saving:false}); }
  },
}));
