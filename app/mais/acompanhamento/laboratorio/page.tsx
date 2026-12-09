'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
/** Historical laboratory retained in source and CI, never mounted in the operational app. */
export default function RetiredTrackingLaboratory(){
 const router=useRouter();useEffect(()=>{router.replace('/mais/acompanhamento');},[router]);
 return null;
}
