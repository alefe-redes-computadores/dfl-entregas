/** Tracking position protocol v1: Firestore readTime as an exact, ordered
 * observation revision, never a client clock. Scope: one physical delivery. */
export const TRACKING_POSITION_REVISION=/^\d{12}\.\d{9}$/;
export function trackingPositionOccurredAt(revision:string):string {
 if(!TRACKING_POSITION_REVISION.test(revision))throw Error('TRACKING_POSITION_REVISION_INVALID');
 const [seconds,nanos]=revision.split('.').map(Number);
 if(seconds<=0||nanos<0||nanos>=1e9)throw Error('TRACKING_POSITION_REVISION_INVALID');
 return new Date(seconds*1000+Math.floor(nanos/1e6)).toISOString();
}
export function trackingPositionEventId(deliveryId:string,revision:string):string {
 return 'evt-v1__delivery.position_changed__'+encodeURIComponent(deliveryId)+'__position-v1-'+revision;
}
export type TrackingPositionState='unassigned'|'assigned'|'active'|'closed';
