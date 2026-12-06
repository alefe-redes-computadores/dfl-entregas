'use client';
import type { TeamMember } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { useOwnerProfile } from '@/store/useOwnerProfile';
import { resolveMemberPhoto, memberPhotoCandidates } from '@/lib/operation/owner-profile';
import { UserAvatar } from '@/components/UserAvatar';
import { ProfileAvatar } from '@/components/customers/ProfileAvatar';

export function TeamMemberAvatar({member}:{member:TeamMember}) {
  const user=useAppStore(s=>s.user);
  const profile=useOwnerProfile(s=>s.profile);
  const photo=resolveMemberPhoto(member,user,profile);
  if(photo) return <span className={'h-10 w-10 shrink-0 overflow-hidden rounded-xl '+(!member.active?'opacity-60':'')}><UserAvatar photoURL={photo} fallbackPhotoURLs={memberPhotoCandidates(member,user,profile)} name={member.name} alt={'Foto de '+member.name}/></span>;
  return <ProfileAvatar value={member.avatar} fallbackTone="violet" inactive={!member.active}/>;
}
