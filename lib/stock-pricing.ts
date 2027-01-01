import { textIdentityKey } from '@/lib/operation/text-identity';
import type { StockProduct, StockSupplier, StockSupply } from '@/types';
import { comparableBaseUnitCost } from '@/lib/stock-commercial-health';
import { effectiveSupplyUnitCosts } from '@/lib/stock-effective-cost';

export type StockPriceInsight = {
  product: StockProduct;
  samples: number;
  median: number;
  lowest: number;
  latest: number;
  bestSupplier?: string;
  savingPercent?: number;
  confidence: 'baixa' | 'média' | 'alta';
  /** Mediana por fornecedor, do mais barato ao mais caro, calculada a partir das compras registradas. */
  suppliers: { key:string; name: string; median: number; samples: number }[];
  effectiveSuppliers: {key:string;name:string;median:number;samples:number;latest:string}[];
  /** Compras comparáveis do produto, da mais recente para a mais antiga. */
  history: {date:string;price:number;supplier:string}[];
};

type PriceObservation = { price: number; supplier: string; supplierKey:string; date: number; effective?:number };
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

/** O histórico é indexado em uma passagem, sem filtrar todas as compras para cada produto. */
export function buildStockPriceInsights(
  products: StockProduct[],
  supplies: StockSupply[],
  suppliers: StockSupplier[],
): StockPriceInsight[] {
  const supplierNames = new Map(suppliers.map((supplier) => [supplier.id, supplier.name]));
  const history = new Map<string, PriceObservation[]>();
  const productsById=new Map(products.map(p=>[p.id,p]));
  for (const supply of supplies) {
    if (supply.status !== 'recebido' && supply.status !== 'conferido') continue;
    const supplier = supplierNames.get(supply.supplier_id || '') || supply.supplier || 'Fornecedor não informado';
    const timestamp = new Date(supply.occurred_at || supply.created_at).getTime();
    if(!Number.isFinite(timestamp))continue;
    const supplierKey=supply.supplier_id?'id:'+supply.supplier_id:supply.supplier?.trim()?'name:'+textIdentityKey(supply.supplier):'';
    const effective=effectiveSupplyUnitCosts(supply);
    for (const [index,item] of supply.items.entries()) {
      if (!item.stock_product_id || productsById.get(item.stock_product_id)?.unit!==item.unit) continue;
      const price = comparableBaseUnitCost(item);
      if (price === null || !Number.isFinite(price) || price <= 0) continue;
      const observations = history.get(item.stock_product_id) || [];
      observations.push({ price, supplier, supplierKey, date: timestamp,effective:effective?.[index] });
      history.set(item.stock_product_id, observations);
    }
  }
  const insights: StockPriceInsight[] = [];
  for (const product of products) {
    const observations = history.get(product.id);
    if (!observations?.length) continue;
    observations.sort((a, b) => b.date - a.date);
    const prices = observations.map((item) => item.price);
    const bySupplier = new Map<string, PriceObservation[]>();
    for (const row of observations) {
      if(!row.supplierKey)continue;
      const values=bySupplier.get(row.supplierKey)||[];
      values.push(row);bySupplier.set(row.supplierKey,values);
    }
    let bestSupplier: string | undefined;
    let bestPrice = Infinity;
    for (const values of bySupplier.values()) {
      const candidate = median(values.map(v=>v.price));
      if (candidate < bestPrice) {
        bestPrice = candidate;
        bestSupplier = values[0].supplier;
      }
    }
    const typicalPrice = median(prices);
    insights.push({
      product,
      samples: observations.length,
      median: typicalPrice,
      lowest: prices.reduce((min,v)=>Math.min(min,v),Infinity),
      latest: observations[0].price,
      bestSupplier,
      savingPercent: typicalPrice > 0 && bestSupplier
        ? Math.max(0, (typicalPrice - bestPrice) / typicalPrice * 100)
        : 0,
      confidence: observations.length >= 8 ? 'alta' : observations.length >= 3 ? 'média' : 'baixa',
      history: observations.map(row=>({date:new Date(row.date).toISOString(),price:row.price,supplier:row.supplier})),
      suppliers: [...bySupplier]
        .map(([key, values]) => ({ key,name:values[0].supplier, median: median(values.map(v=>v.price)), samples: values.length }))
        .sort((a, b) => a.median - b.median||a.key.localeCompare(b.key)),
      effectiveSuppliers:[...bySupplier].flatMap(([key,rows])=>{
        const qualified=rows.filter(r=>r.effective!==undefined);
        return qualified.length?[{key,name:qualified[0].supplier,median:median(qualified.map(r=>r.effective!)),samples:qualified.length,latest:new Date(qualified[0].date).toISOString()}]:[];
      }).sort((a,b)=>a.median-b.median||a.key.localeCompare(b.key)),
    });
  }
  return insights.sort((a, b) => (b.savingPercent || 0) - (a.savingPercent || 0));
}

/** Por que o histórico está vazio: compra ainda não recebida, item sem preço comparável ou nada registrado. */
export function priceHistoryGap(products: readonly StockProduct[], supplies: readonly StockSupply[]): string {
  const pending = supplies.filter(s => s.status === 'solicitado' || s.status === 'em_compra').length;
  if (pending) return `${pending === 1 ? '1 compra ainda não foi recebida' : `${pending} compras ainda não foram recebidas`}. O preço entra quando o recebimento é confirmado.`;
  const units = new Map(products.map(p => [p.id, p.unit]));
  const unusable = supplies.filter(s => s.status === 'recebido' || s.status === 'conferido').flatMap(s => s.items)
    .filter(item => !item.stock_product_id || units.get(item.stock_product_id) !== item.unit || !((comparableBaseUnitCost(item) ?? 0) > 0)).length;
  if (unusable) return `${unusable === 1 ? '1 item recebido está' : `${unusable} itens recebidos estão`} sem preço, sem produto vinculado ou em unidade diferente da do cadastro.`;
  return 'O preço aparece depois da primeira compra recebida com valor informado.';
}
