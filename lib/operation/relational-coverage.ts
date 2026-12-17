/** Read-only inspection of explicit identifiers in the loaded operational snapshot.
 * Absence is a local coverage finding, NOT proof of a deleted remote record.
 * Never infer an identity from display names; never repair or persist in this projection. */
export type RelationalSource = {id:string};
type Order = RelationalSource & {customer_id?:string|null;route_id?:string|null;drinks_catalog_links?:readonly {product_id?:string|null}[]|null};
type Route = RelationalSource & {motoboy_id?:string|null;assembly_member_id?:string|null};
type Purchase = RelationalSource & {supplier_id?:string|null;freight_motoboy_id?:string|null;purchaser_id?:string|null;items?:readonly {stock_product_id?:string|null}[]|null;freight_kind?:string|null;freight_posting_id?:string|null;freight_posted_at?:string|null};
type Expense = RelationalSource & {motoboy_id?:string|null};
type Movement = RelationalSource & {product_id?:string|null;supply_id?:string|null;team_member_id?:string|null;source_delivery_ids?:readonly string[]|null};
type Adjustment = RelationalSource & {motoboy_id?:string|null;stock_supply_id?:string|null;return_delivery_id?:string|null};
export type RelationKind='customer'|'route'|'courier'|'assembly'|'beverage'|'supplier'|'freight'|'expense'|'stockProduct'|'stockSupply'|'adjustmentCourier'|'adjustmentSupply'|'adjustmentDelivery'|'purchaseBuyer'|'purchaseProduct'|'movementTeam'|'movementDelivery'|'freightExpense'|'freightAdjustment';
export type RelationFinding={kind:RelationKind;sourceId:string;targetId:string;reason:'not_loaded'|'merged'|'ambiguous';href:string};
export type RelationSnapshot={deliveries:readonly Order[];routes:readonly Route[];customers:readonly (RelationalSource&{merged_into?:string|null})[];motoboys:readonly RelationalSource[];teamMembers:readonly RelationalSource[];stockSupplies:readonly Purchase[];stockSuppliers:readonly RelationalSource[];stockProducts:readonly RelationalSource[];operationalExpenses:readonly Expense[];stockMovements:readonly Movement[];motoboyAdjustments:readonly Adjustment[]};
const idHref=(path:string,id:string)=>path+'?id='+encodeURIComponent(id);
const index=<T extends RelationalSource>(rows:readonly T[])=>{
 const map=new Map<string,T>(),duplicates=new Set<string>();
 for(const row of rows){if(!row.id)continue;if(map.has(row.id))duplicates.add(row.id);else map.set(row.id,row);}
 return {map,duplicates};
};
export function inspectLoadedRelations(s:RelationSnapshot){
 const customers=index(s.customers),routes=index(s.routes),motoboys=index(s.motoboys),team=index(s.teamMembers),suppliers=index(s.stockSuppliers),products=index(s.stockProducts),supplies=index(s.stockSupplies),deliveries=index(s.deliveries),expenses=index(s.operationalExpenses),adjustments=index(s.motoboyAdjustments);
 const findings:RelationFinding[]=[];
 const seen=new Set<string>();
 let checked=0;
 const check=<T extends RelationalSource>(kind:RelationKind,source:RelationalSource,target:string|null|undefined,lookup:ReturnType<typeof index<T>>,href:string,merged?:(row:T)=>boolean)=>{
   if(typeof target!=='string'||!target.trim()||!source.id)return;
   const key=JSON.stringify([kind,source.id,target]);if(seen.has(key))return;seen.add(key);checked++;
   const row=lookup.map.get(target);
   const reason=lookup.duplicates.has(target)?'ambiguous':!row?'not_loaded':merged?.(row)?'merged':null;
   if(reason)findings.push({kind,sourceId:source.id,targetId:target,reason,href});
 };
 for(const d of s.deliveries){
   const href=idHref('/entregas/details',d.id);
   check('customer',d,d.customer_id,customers,href,c=>Boolean(c.merged_into));
   // The known synthetic route IDs are excluded by the caller's canonical policy.
   check('route',d,d.route_id,routes,href);
   for(const beverage of Array.isArray(d.drinks_catalog_links)?d.drinks_catalog_links:[])if(beverage)check('beverage',d,beverage.product_id,products,href);
 }
 for(const route of s.routes){
   const href=idHref('/rotas/details',route.id);
   check('courier',route,route.motoboy_id,motoboys,href);
   check('assembly',route,route.assembly_member_id,team,href);
 }
 for(const supply of s.stockSupplies){
   const href=idHref('/abastecimentos/detalhes',supply.id);
   check('supplier',supply,supply.supplier_id,suppliers,href);
   check('freight',supply,supply.freight_motoboy_id,motoboys,href);
   check('purchaseBuyer',supply,supply.purchaser_id,team,href);
   for(const item of Array.isArray(supply.items)?supply.items:[])if(item)check('purchaseProduct',supply,item.stock_product_id,products,href);
   if(supply.freight_posted_at&&supply.freight_kind==='uber')check('freightExpense',supply,supply.freight_posting_id,expenses,href);
   if(supply.freight_posted_at&&supply.freight_kind==='motoboy')check('freightAdjustment',supply,supply.freight_posting_id,adjustments,href);
 }
 for(const expense of s.operationalExpenses)check('expense',expense,expense.motoboy_id,motoboys,'/despesas');
 for(const movement of s.stockMovements){
   check('stockProduct',movement,movement.product_id,products,'/estoque/relatorios');
   check('stockSupply',movement,movement.supply_id,supplies,'/estoque/relatorios');
   check('movementTeam',movement,movement.team_member_id,team,'/estoque/relatorios');
   for(const orderId of Array.isArray(movement.source_delivery_ids)?movement.source_delivery_ids:[])check('movementDelivery',movement,orderId,deliveries,'/estoque/relatorios');
 }
 for(const adjustment of s.motoboyAdjustments){
   check('adjustmentCourier',adjustment,adjustment.motoboy_id,motoboys,'/motoboys?filter=acertos');
   check('adjustmentSupply',adjustment,adjustment.stock_supply_id,supplies,'/motoboys?filter=acertos');
   check('adjustmentDelivery',adjustment,adjustment.return_delivery_id,deliveries,'/motoboys?filter=acertos');
 }
 return {checked,findings,matched:checked-findings.length};
}
