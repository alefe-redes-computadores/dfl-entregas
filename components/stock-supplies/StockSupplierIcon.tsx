// components/stock-supplies/StockSupplierIcon.tsx
'use client';
import { Beef, Flame, Leaf, Package, ShoppingCart, Store, Truck, Bike, Wheat } from 'lucide-react';
import { resolveProfileAvatar } from '@/components/customers/ProfileAvatar';
import { STOCK_SUPPLIER_STYLE, supplierVisualType } from '@/lib/stock-suppliers';
import type { StockSupplier,StockSupplierType } from '@/types';

const icons={'shopping-cart':ShoppingCart,package:Package,beef:Beef,flame:Flame,leaf:Leaf,truck:Truck,bread:Wheat,bike:Bike,store:Store};

const categoryAvatarDefaults=(type:StockSupplierType)=>({
 supermercado:{icon:'cart',tone:'emerald'},embalagens:{icon:'package',tone:'amber'},acougue:{icon:'beef',tone:'red'},gas:{icon:'flame',tone:'amber'},hortifruti:{icon:'leaf',tone:'emerald'},distribuidor:{icon:'truck',tone:'violet'},padaria:{icon:'wheat',tone:'orange'},motoboy:{icon:'bike',tone:'sky'},outro:{icon:'store',tone:'zinc'},
} as const)[type]||{icon:'store',tone:'zinc'} as const;
/** Brand suggestions are display defaults only; an explicit avatar always wins. */
export function supplierAvatarDefaults(type:StockSupplierType,name?:string){
 const normalized=(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 if(type==='supermercado'&&/^atacadao(?:\s|$)/.test(normalized))return {icon:'cart',tone:'orange'} as const;
 if(type==='supermercado'&&/^(?:supermercados?\s+)?bernardao(?:\s|$)/.test(normalized))return {icon:'cart',tone:'sky'} as const;
 return categoryAvatarDefaults(type);
}
export function StockSupplierIcon({supplier,fallbackType='outro',size=18}:{supplier?:Pick<StockSupplier,'type'|'avatar'>&Partial<Pick<StockSupplier,'name'>>;fallbackType?:StockSupplierType;size?:number}){
 const type=supplierVisualType(supplier?.type||fallbackType,supplier?.name);
 const style=STOCK_SUPPLIER_STYLE[type];
 const defaults=supplierAvatarDefaults(type,supplier?.name);
 const brandDefault=(type==='supermercado'&&defaults.tone==='orange')||(type==='supermercado'&&defaults.tone==='sky');
 const custom=supplier?.avatar||brandDefault?resolveProfileAvatar(supplier?.avatar,defaults.icon,defaults.tone):null;
 const Icon=custom?.Icon||icons[style.icon as keyof typeof icons]||Store;
 return <span aria-hidden="true" data-supplier-icon={custom?.key||style.icon} className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${custom?custom.className+' border-zinc-700/70':style.className}`}><Icon size={size}/></span>;
}
