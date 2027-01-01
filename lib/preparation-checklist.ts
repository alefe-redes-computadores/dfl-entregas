import type { Delivery, PreparationReviewTask } from '@/types';
import { componentLabel, compositionLine, distributionLabels, extraLabel } from './operation/order-composition';
import { parseBeverageTokens } from './operation/beverage-normalization';

export type PreparationItem = { key: string; label: string; details?: string[]; kind?: 'note' };

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
const text = (value: unknown) => clean(String(value ?? ''));
const quantity = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 1;

/** Kitchen tasks exclude beverages; the original beverage field remains the expedition authority. */
export function preparationItems(delivery: Pick<Delivery, 'site_order_commercial' | 'manual_order_items' | 'drinks' | 'drinks_manual_override'>): PreparationItem[] {
  // `marks` preserva a identidade histórica das marcações; `details` é o que se lê.
  const rows: {label:string; details:string[]; marks?:string[]; identity?:string}[] = [];
  const snapshot = delivery.site_order_commercial;
  const siteItems = snapshot?.items;
  const beverageNames=new Set(parseBeverageTokens(delivery.drinks||'').map(token=>token.name));
  const knownDrink=(value:string)=>{
    const tokens=parseBeverageTokens(value);
    return tokens.length===1&&beverageNames.has(tokens[0].name);
  };
  if (Array.isArray(siteItems) && siteItems.length) {
    for (const item of siteItems) {
      const name = text(item?.name);
      if (!name) continue;
      const marks = (item.components ?? []).flatMap(component => {
        const name = text(component.name);
        if (!name) return [];
        const note = text(component.note);
        return [`${quantity(component.quantity)}x ${name}${note ? ' · '+note : ''}`];
      });
      for (const addon of item.selected_addons ?? item.selectedAddons ?? []) {
        const name = text(addon.name);
        if (name) marks.push('Adicional: '+name);
      }
      const line = compositionLine(item);
      // Standalone drinks are represented by the expedition field, never a kitchen task.
      if(knownDrink(name)&&!line.components.some(component=>!component.drink&&!knownDrink(component.name))&&!line.extras.length)continue;
      const distribution = line.distribution ? distributionLabels(line.distribution) : [];
      // Trocar quem recebe o quê reabre a conferência; pedidos sem distribuição mantêm a marcação.
      marks.push(...distribution);
      const details = [...line.components.filter(component=>!component.drink&&!knownDrink(component.name)).map(componentLabel), ...line.extras.map(extra => 'Adicional: '+extraLabel(extra)), ...distribution];
      const common = [
        ...(line.incomplete ? ['Composição incompleta no registro — conferir cadastro'] : []),
        ...(line.observation ? ['Observação: '+line.observation] : []),
      ];
      marks.push(...common);
      details.push(...common);
      rows.push({label:`${quantity(item.quantity)}x ${name}`,details,marks});
    }
    const note = text(snapshot?.order_note);
    if(note) rows.push({label:'Observação do pedido',details:[note],identity:'order-note'});
    // Operator beverage overrides remain on the order and departure checklist.
  } else {
    for (const line of String(delivery.manual_order_items ?? '').split(/\n|;/)) {
      const label = clean(line);
      if (label&&!knownDrink(label)) rows.push({label,details:[]});
    }
    // Do not add the separate beverage field to the kitchen list.
  }
  const seen = new Map<string, number>();
  return rows.map(({label,details,marks,identity}) => {
    // Same physical content -> same mark. A changed component/add-on/note
    // invalidates only that line, even when name and quantity stayed identical.
    // Price/payment edits and ordering of the detail list are irrelevant.
    const content = marks ?? details;
    const base = content.length || identity
      ? 'prep-v2:'+JSON.stringify([identity ?? label.toLowerCase(),content.map(x=>x.toLowerCase()).sort()])
      : label.toLowerCase();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { key: n > 1 ? `${base}#${n}` : base, label, ...(details.length ? {details} : {}), ...(identity ? {kind:'note' as const} : {}) };
  });
}

/** Mantém só marcações que ainda existem no pedido (itens editados não deixam marcas órfãs). */
export function preparationProgress(items: PreparationItem[], checked: readonly string[] | undefined) {
  const valid = new Set(items.map(item => item.key));
  const done = new Set((checked ?? []).filter(key => valid.has(key)));
  return { done: done.size, total: items.length, checked: done, stale: new Set((checked ?? []).filter(key => !valid.has(key))).size };
}

export function togglePreparationKey(checked: readonly string[] | undefined, key: string): string[] {
  const set = new Set(checked ?? []);
  if (set.has(key)) set.delete(key); else set.add(key);
  return [...set];
}


/** A legacy pending review has no nominal diff; never invent its previous contents. */
export function preparationReviewTasks(review:NonNullable<Delivery['preparation_review']>):PreparationReviewTask[] {
  return review.tasks?.length ? review.tasks : [{id:'legacy',kind:'legacy',item_key:'',label:'Conferir o conteúdo atual com a cozinha (alteração anterior sem detalhamento)'}];
}
function reviewTask(kind:'added'|'removed',item:PreparationItem):PreparationReviewTask {
  return {id:kind+':'+item.key,kind,item_key:item.key,label:item.label,...(item.details?.length?{details:item.details}:{})};
}
/** Only the winning commercial revision calls this. Pending changes survive later
 * edits; superseded additions become removals, never a check on an absent line. */
export function preparationReviewForChange(delivery:Delivery, next:NonNullable<Delivery['site_order_commercial']>, eventId:string, occurredAt:string, force=false) {
  const oldItems=preparationItems(delivery), newItems=preparationItems({...delivery,site_order_commercial:next});
  const oldMap=new Map(oldItems.map(item=>[item.key,item])), newMap=new Map(newItems.map(item=>[item.key,item]));
  const additions=newItems.filter(item=>!oldMap.has(item.key));
  const removals=oldItems.filter(item=>!newMap.has(item.key));
  if(!force&&!additions.length&&!removals.length)return null;
  const status=String(delivery.site_order_status??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const started=Boolean(delivery.preparation_started_at||delivery.preparation_ready_at||delivery.pickup_ready_at||delivery.preparation_checklist?.length||/producao|pronto|saiu/.test(status));
  if(!started&&!force)return null;
  const tasks=new Map<string,PreparationReviewTask>();
  const previous=delivery.preparation_review;
  if(previous&&!previous.acknowledged_at)for(const task of preparationReviewTasks(previous)){
    if(task.kind==='legacy'){tasks.set('legacy',task);continue;}
    const current=newMap.get(task.item_key);
    const nextTask=current?reviewTask('added',current):reviewTask('removed',taskToItem(task));
    tasks.set(nextTask.item_key,nextTask);
  }
  for(const item of removals)tasks.set(item.key,reviewTask('removed',item));
  for(const item of additions)tasks.set(item.key,reviewTask('added',item));
  if(!tasks.size)tasks.set("legacy",{id:"legacy",kind:"legacy",item_key:"",label:"Conferir a revisão comercial atual do pedido"});
  const list=[...tasks.values()];
  return {
    preparation_checklist:(delivery.preparation_checklist??[]).filter(key=>oldMap.has(key)&&newMap.has(key)&&!tasks.has(key)),
    preparation_review:{event_id:eventId,occurred_at:occurredAt,added:list.filter(t=>t.kind==='added').length,removed:list.filter(t=>t.kind==='removed').length,tasks:list},
  };
}
function taskToItem(task:PreparationReviewTask):PreparationItem{return {key:task.item_key,label:task.label,...(task.details?{details:task.details}:{})};}
export function hasPendingPreparationReview(delivery:Pick<Delivery,'preparation_review'>):boolean{
  return Boolean(delivery.preparation_review&&!delivery.preparation_review.acknowledged_at);
}
/** Compare exact revision and require explicit acknowledgement of every task.
 * A replay of an already acknowledged event never changes its timestamp. */
export function acknowledgePreparationReview(review:Delivery['preparation_review'],eventId:string,at:string,selected:readonly string[]=[]){
  if(!review||review.event_id!==eventId)throw Error('O pedido recebeu outra revisão. Confira o conteúdo atual.');
  if(review.acknowledged_at)return review;
  const required=preparationReviewTasks(review);
  const confirmed=new Set(selected);
  if(confirmed.size!==required.length||!required.every(task=>confirmed.has(task.id)))throw Error('Confira cada alteração antes de confirmar a revisão.');
  return {...review,acknowledged_at:at};
}
/** Server-side transaction uses the current order, not an optimistic client list.
 * Only newly confirmed current rows are marked; unaffected marks are retained. */
export function confirmPreparationReview(delivery:Delivery,eventId:string,selected:readonly string[],at:string){
  const previous=delivery.preparation_review;
  const review=acknowledgePreparationReview(previous,eventId,at,selected);
  if(review===previous)return null;
  const valid=new Set(preparationItems(delivery).map(item=>item.key));
  const checked=new Set((delivery.preparation_checklist??[]).filter(key=>valid.has(key)));
  for(const task of preparationReviewTasks(review))if(task.kind==='added'){
    if(!valid.has(task.item_key))throw Error('A composição mudou. Atualize a revisão antes de confirmar.');
    checked.add(task.item_key);
  }
  return {preparation_review:review,preparation_checklist:[...checked]};
}
