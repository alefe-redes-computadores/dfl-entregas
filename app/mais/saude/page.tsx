'use client';
import {PageHeader} from '@/components/layout/PageHeader';
import {LiveHealthView} from '@/components/operation/LiveHealth';
import {DeviceHealthRows} from '@/components/operation/DeviceHealthRows';
import {isSuperadminUid} from '@/lib/access/roles';
import {useAppStore} from '@/store/useAppStore';
export default function ServiceHealthPage(){
 const uid=useAppStore(s=>s.user?.uid);
 return <main className="dfl-page mx-auto max-w-2xl"><PageHeader title="Saúde dos serviços" subtitle="Disponibilidade e pendências" to="/mais" tone="sky"/>{isSuperadminUid(uid)?<><LiveHealthView/><DeviceHealthRows/></>:<p className="rounded-xl border border-zinc-800 p-4 text-sm">Consulta restrita ao proprietário.</p>}</main>;
}
