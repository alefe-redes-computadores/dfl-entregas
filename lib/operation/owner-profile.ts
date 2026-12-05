/** Visual identity only. Never grants access or infers an identity from a name. */
export type OwnerProfile = { uid: string; linkedMemberId: string | null; photoData: string | null; revision: number };
export type VisualAccount = { uid?: string | null; photoURL?: string | null; providerData?: ReadonlyArray<{ providerId: string; photoURL?: string | null }> } | null | undefined;
export type VisualMember = { id: string; photo_url?: string | null } | null | undefined;
export const MAX_PROFILE_PHOTO_LENGTH = 28000;
export function validProfilePhoto(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_PROFILE_PHOTO_LENGTH &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}
export function safePhotoURL(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048) return undefined;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? value : undefined; } catch { return undefined; }
}
export function googlePhoto(account: VisualAccount) {
  return safePhotoURL(account?.providerData?.find(p => p.providerId === 'google.com')?.photoURL) || safePhotoURL(account?.photoURL);
}
export function normalizeOwnerProfile(value: unknown, uid: string): OwnerProfile | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Partial<OwnerProfile>;
  if (row.uid !== uid || !Number.isSafeInteger(row.revision) || (row.revision ?? -1) < 0) return null;
  return { uid, revision: row.revision!, linkedMemberId: typeof row.linkedMemberId === 'string' && row.linkedMemberId.length > 0 && row.linkedMemberId.length <= 160 && !row.linkedMemberId.includes('/') ? row.linkedMemberId : null, photoData: validProfilePhoto(row.photoData) ? row.photoData : null };
}
export function resolveOwnerPhoto(account: VisualAccount, profile?: OwnerProfile | null) {
  return profile && profile.uid === account?.uid && validProfilePhoto(profile.photoData) ? profile.photoData : googlePhoto(account);
}
export function resolveMemberPhoto(member: VisualMember, account: VisualAccount, profile?: OwnerProfile | null) {
  if (!member) return undefined;
  if (profile && account?.uid === profile.uid && member.id === profile.linkedMemberId) return resolveOwnerPhoto(account, profile) || safePhotoURL(member.photo_url);
  return safePhotoURL(member.photo_url);
}

export function ownerPhotoCandidates(account:VisualAccount,profile?:OwnerProfile|null):string[]{
 const custom=profile&&profile.uid===account?.uid&&validProfilePhoto(profile.photoData)?profile.photoData:undefined;
 return [...new Set([custom,safePhotoURL(account?.providerData?.find(p=>p.providerId==='google.com')?.photoURL),safePhotoURL(account?.photoURL)].filter((v):v is string=>Boolean(v)))];
}
export function memberPhotoCandidates(member:VisualMember,account:VisualAccount,profile?:OwnerProfile|null):string[]{
 if(!member)return [];
 const own=profile&&profile.uid===account?.uid&&member.id===profile.linkedMemberId?ownerPhotoCandidates(account,profile):[];
 const photo=safePhotoURL(member.photo_url);
 return [...new Set([...own,...(photo?[photo]:[])])];
}
