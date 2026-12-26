'use client';

import { Apple, Banana, Beef, Bike, Building2, CarFront, Check, ChefHat, ClipboardList, Cookie, CupSoda, Egg, Fish, HeartHandshake, IceCreamCone, Milk, Pizza, Receipt, Sandwich, ShoppingBag, Wrench, ChevronDown, Coffee, Flame, Headset, Leaf, Package, ShoppingBasket, ShoppingCart, Store, Truck, UserCog, UserRound, UsersRound, Wheat } from 'lucide-react';

const icons = {
  user: { Icon: UserRound, label: 'Pessoa' },
  users: { Icon: UsersRound, label: 'Grupo' },
  bike: { Icon: Bike, label: 'Moto / bicicleta' },
  package: { Icon: Package, label: 'Pedido / embalagem' },
  cart: { Icon: ShoppingCart, label: 'Compras' },
  wheat: { Icon: Wheat, label: 'Padaria' },
  beef: { Icon: Beef, label: 'Açougue' },
  flame: { Icon: Flame, label: 'Gás' },
  leaf: { Icon: Leaf, label: 'Hortifrúti' },
  truck: { Icon: Truck, label: 'Distribuição' },
  store: { Icon: Store, label: 'Loja' },
  chef: { Icon: ChefHat, label: 'Cozinha' },
  headset: { Icon: Headset, label: 'Atendimento' },
  admin: { Icon: UserCog, label: 'Administração' },
  basket: { Icon: ShoppingBasket, label: 'Cesta' },
  car: { Icon: CarFront, label: 'Carro / transporte' },
  coffee: { Icon: Coffee, label: 'Café / alimentação' },
  fruit:{Icon:Apple,label:'Frutas'},banana:{Icon:Banana,label:'Bananas'},egg:{Icon:Egg,label:'Ovos'},fish:{Icon:Fish,label:'Peixaria'},milk:{Icon:Milk,label:'Laticínios'},cookie:{Icon:Cookie,label:'Doces'},drink:{Icon:CupSoda,label:'Bebidas'},icecream:{Icon:IceCreamCone,label:'Sorvetes'},pizza:{Icon:Pizza,label:'Pizzaria'},sandwich:{Icon:Sandwich,label:'Lanchonete'},building:{Icon:Building2,label:'Empresa'},bag:{Icon:ShoppingBag,label:'Sacolas'},receipt:{Icon:Receipt,label:'Financeiro'},clipboard:{Icon:ClipboardList,label:'Conferência'},wrench:{Icon:Wrench,label:'Manutenção'},care:{Icon:HeartHandshake,label:'Relacionamento'},
} as const;
const tones = {
  sky: { label: 'Azul', className: 'bg-sky-500/10 text-sky-400', dot: 'bg-sky-400' },
  emerald: { label: 'Verde', className: 'bg-emerald-500/10 text-emerald-400', dot: 'bg-emerald-400' },
  amber: { label: 'Âmbar', className: 'bg-amber-500/10 text-amber-300', dot: 'bg-amber-400' },
  orange: { label: 'Laranja', className: 'bg-orange-500/10 text-orange-300', dot: 'bg-orange-400' },
  yellow: { label: 'Amarelo', className: 'bg-keeta/10 text-keeta-soft', dot: 'bg-keeta' },
  violet: { label: 'Violeta', className: 'bg-violet-500/10 text-violet-300', dot: 'bg-violet-400' },
  red: { label: 'Vermelho', className: 'bg-red-500/10 text-red-400', dot: 'bg-red-400' },
  zinc: { label: 'Neutro', className: 'bg-zinc-800 text-zinc-400', dot: 'bg-zinc-400' },
} as const;
type IconKey=keyof typeof icons;
type ToneKey=keyof typeof tones;
const own=(o:object,k:string)=>Object.prototype.hasOwnProperty.call(o,k);

/** Existing avatar field; only explicit selections or neutral defaults.
 * Old manually chosen person icons stay neutral, never infer from a name. */
export function resolveProfileAvatar(value: string | undefined, fallbackIcon:IconKey='user', fallbackTone:ToneKey='emerald') {
  const [rawIcon,rawTone]=String(value||'').split('-');
  const key:IconKey=own(icons,rawIcon)?rawIcon as IconKey:
    ['man','woman','person'].includes(rawIcon)?'user':fallbackIcon;
  const oldTone=rawTone==='purple'?'violet':rawTone;
  const tone:ToneKey=own(tones,oldTone)?oldTone as ToneKey:fallbackTone;
  return {key,tone,Icon:icons[key].Icon,className:tones[tone].className};
}
export function ProfileAvatar({value,fallbackIcon='user',fallbackTone='emerald',inactive=false,size=19,className='grid h-10 w-10 shrink-0 place-items-center rounded-xl'}:{
  value?:string;fallbackIcon?:IconKey;fallbackTone?:ToneKey;inactive?:boolean;size?:number;className?:string;
}) {
  const {key,tone,Icon,className:colors}=resolveProfileAvatar(value,fallbackIcon,fallbackTone);
  return <span aria-hidden="true" data-profile-icon={key} data-profile-tone={tone} className={className+' '+(inactive?'bg-zinc-800 text-zinc-500':colors)}><Icon size={size}/></span>;
}
export function ProfileAvatarPicker({value,onChange,fallbackIcon='user',fallbackTone='emerald'}:{
  value?:string;onChange:(value:string)=>void;fallbackIcon?:IconKey;fallbackTone?:ToneKey;
}) {
  const {key,tone}=resolveProfileAvatar(value,fallbackIcon,fallbackTone);
  return <details className="group rounded-[20px] border border-zinc-800 bg-zinc-900/35 p-3">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">
      <ProfileAvatar value={value} fallbackIcon={fallbackIcon} fallbackTone={fallbackTone}/>
      <span className="min-w-0 flex-1"><b className="block text-xs font-black text-zinc-200">Ícone e cor do perfil</b><small className="text-[10px] text-zinc-500">Personalização opcional</small></span>
      <ChevronDown size={16} className="text-zinc-500 transition-transform group-open:rotate-180"/>
    </summary>
    <div className="mt-3 space-y-3 border-t border-zinc-800 pt-3" aria-label="Personalização visual do perfil">
      {([{label:'Pessoas e equipe',keys:['user','users','admin','headset','chef','care']},{label:'Alimentos e bebidas',keys:['wheat','beef','leaf','coffee','fruit','banana','egg','fish','milk','cookie','drink','icecream','pizza','sandwich']},{label:'Compras e operação',keys:['cart','basket','package','bag','store','building','flame','receipt','clipboard','wrench']},{label:'Transporte',keys:['bike','truck','car']}] as {label:string;keys:IconKey[]}[]).map(group=><div key={group.label}><p className="mb-2 text-xs font-bold text-zinc-400">{group.label}</p><div className="grid grid-cols-5 gap-1.5" role="group" aria-label={group.label}>
        {group.keys.map(item=>{const {Icon,label}=icons[item];return <button key={item} type="button" aria-label={label} title={label} aria-pressed={key===item} onClick={()=>onChange(item+'-'+tone)} className={'grid min-h-12 place-items-center rounded-xl border '+(key===item?'border-sky-400/50 bg-sky-500/10 text-sky-300':'border-zinc-800 text-zinc-400')}><Icon size={20}/></button>;})}
      </div></div>)}
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7" role="group" aria-label="Cor">
        {(Object.keys(tones) as ToneKey[]).map(item=><button key={item} type="button" aria-label={tones[item].label} aria-pressed={tone===item} onClick={()=>onChange(key+'-'+item)} className={'grid min-h-10 place-items-center rounded-xl border '+(tone===item?'border-zinc-300':'border-zinc-800')}><span className={'grid h-5 w-5 place-items-center rounded-full text-zinc-950 '+tones[item].dot}>{tone===item&&<Check size={13}/>}</span></button>)}
      </div>
    </div>
  </details>;
}
