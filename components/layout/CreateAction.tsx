'use client';
import {useRouter} from 'next/navigation';
import {Plus,UserPlus,PackagePlus,Route,ShoppingCart,Boxes,Bike,ShieldCheck,UsersRound} from 'lucide-react';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
const tones={sky:'border-sky-500/30 bg-sky-500/10 text-sky-200',emerald:'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',amber:'border-amber-500/30 bg-amber-500/10 text-amber-200',violet:'border-violet-500/30 bg-violet-500/10 text-violet-200',rose:'border-rose-500/30 bg-rose-500/10 text-rose-200'};
const icons={user:UserPlus,order:PackagePlus,route:Route,purchase:ShoppingCart,stock:Boxes,bike:Bike,shield:ShieldCheck,team:UsersRound,plus:Plus};
export function CreateAction({label,href,onClick,tone='emerald',kind='plus',compact=false}:{compact?:boolean;label:string;href?:string;onClick?:()=>void;tone?:keyof typeof tones;kind?:keyof typeof icons}){
 const router=useRouter(),Icon=icons[kind];
 return <button type="button" aria-label={label} onClick={()=>onClick?onClick():href&&router.push(withCurrentOperationalReturnTo(href,true))} className={'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-black transition active:scale-95 focus-visible:ring-2 focus-visible:ring-current '+(compact?'max-[399px]:w-11 max-[399px]:px-0 ':'')+/* Ordem v2: criar tem uma cor só em todos os módulos; `tone` fica só como área de origem. */tones.amber+' data-create-'+tone}><Icon size={16}/>{compact?<span className="max-[399px]:sr-only">{label}</span>:<>{/* Abaixo de 360px mostra só "Novo"/"Nova" para não descer para uma segunda linha; o nome completo segue no aria-label. */}<span className="max-[359px]:hidden">{label}</span><span aria-hidden="true" className="hidden max-[359px]:inline">{label.split(' ')[0]}</span></>}</button>;
}
