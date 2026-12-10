export type ShiftRosterSelection={motoboyIds:string[];teamMemberIds:string[]};
export type ShiftRoster=ShiftRosterSelection&{updatedAt:string};
export type ShiftRosterChange=ShiftRosterSelection&{expectedRevision:string};
export type ShiftReceipt={date:string;openedAt:string;closedAt:string|null;roster?:ShiftRoster;rosterHistory?:ShiftRoster[]};
export type ShiftSettings={isOpen?:boolean;settlementShift?:ShiftReceipt;settlementShiftHistory?:Record<string,ShiftReceipt>};
const valid=(value:ShiftReceipt|undefined):value is ShiftReceipt=>Boolean(value&&/^\d{4}-\d{2}-\d{2}$/.test(value.date)&&Number.isFinite(Date.parse(value.openedAt))&&(value.closedAt===null||Number.isFinite(Date.parse(value.closedAt))&&Date.parse(value.closedAt)>=Date.parse(value.openedAt)));
export function selectedShiftContext(settings:ShiftSettings,selectedDate:string,today:string){
 const current=settings.settlementShift;
 if(valid(current)&&current.date===selectedDate&&settings.isOpen===true&&current.closedAt===null)return {state:'open' as const,receipt:current,canManage:true};
 const receipts=Object.values(settings.settlementShiftHistory||{}).filter(r=>valid(r)&&r.date===selectedDate&&r.closedAt!==null);
 if(valid(current)&&current.date===selectedDate&&current.closedAt!==null)receipts.push(current);
 const closed=receipts.sort((a,b)=>String(b.closedAt).localeCompare(String(a.closedAt)))[0];
 if(closed&&!(settings.isOpen===true&&selectedDate===today&&!valid(current)))return {state:'closed' as const,receipt:closed,canManage:selectedDate===today&&settings.isOpen!==true};
 if(selectedDate===today&&settings.isOpen===true)return {state:'unknown' as const,receipt:undefined,canManage:!valid(current)||current.closedAt!==null};
 return {state:'unknown' as const,receipt:undefined,canManage:selectedDate===today&&settings.isOpen!==true};
}
/** Revision is the identity of the observed transition and roster, not the calendar. */
export function shiftRevision(settings:ShiftSettings):string {
 const s=settings.settlementShift;
 return JSON.stringify([Boolean(settings.isOpen),s?.openedAt??null,s?.closedAt??null,s?.roster?.updatedAt??null,s?.roster?.motoboyIds??null,s?.roster?.teamMemberIds??null]);
}
export function normalizeShiftRoster(selection:ShiftRosterSelection):ShiftRosterSelection {
 const normalize=(ids:string[])=>{
  if(!Array.isArray(ids)||ids.length>80||ids.some(id=>typeof id!=='string'||!id||id.length>128||id.includes('/')))throw Error('Seleção de equipe inválida.');
  return [...new Set(ids)].sort();
 };
 return {motoboyIds:normalize(selection.motoboyIds),teamMemberIds:normalize(selection.teamMemberIds)};
}
function withRoster(shift:ShiftReceipt,change:ShiftRosterSelection,at:string):ShiftReceipt {
 const next=normalizeShiftRoster(change);
 if(shift.roster&&JSON.stringify(normalizeShiftRoster(shift.roster))===JSON.stringify(next))return shift;
 const history=[...(shift.rosterHistory||[]),...(shift.roster?[shift.roster]:[])];
 if(history.length>80)throw Error('Limite de alterações da equipe neste expediente. Preserve o histórico antes de continuar.');
 return {...shift,roster:{...next,updatedAt:at},rosterHistory:history};
}
/** Real state transition. No inference from hours or routes, no legacy synthetic opening. */
export function transitionShift(previous:ShiftSettings,expected:ShiftSettings,requested:boolean|undefined,at:string,date:string,rosterChange?:ShiftRosterChange):ShiftSettings{
 if(rosterChange&&rosterChange.expectedRevision!==shiftRevision(previous))throw Error('O expediente ou a equipe mudou em outro aparelho. Reabra a conferência.');
 if(requested===undefined){
  if(!rosterChange||previous.isOpen!==true||!valid(previous.settlementShift)||previous.settlementShift.closedAt!==null)throw Error('Não há expediente aberto com identificação confirmada.');
  return {isOpen:true,settlementShift:withRoster(previous.settlementShift,rosterChange,at),...(previous.settlementShiftHistory?{settlementShiftHistory:previous.settlementShiftHistory}:{})};
 }
 if(previous.isOpen===requested)return {isOpen:requested,...(previous.settlementShift?{settlementShift:previous.settlementShift}:{}),...(previous.settlementShiftHistory?{settlementShiftHistory:previous.settlementShiftHistory}:{})};
 if(Boolean(previous.isOpen)!==Boolean(expected.isOpen)||previous.settlementShift?.openedAt!==expected.settlementShift?.openedAt||previous.settlementShift?.closedAt!==expected.settlementShift?.closedAt)throw Error('O expediente mudou em outro aparelho. Atualize antes de continuar.');
 const history={...previous.settlementShiftHistory};
 let shift=previous.settlementShift;
 if(valid(shift)&&shift.closedAt)history[shift.openedAt]=shift;
 if(requested){shift={date,openedAt:at,closedAt:null};if(rosterChange)shift=withRoster(shift,rosterChange,at);}
 else if(valid(shift)&&shift.closedAt===null){shift={...shift,closedAt:at};if(!valid(shift))throw Error('Horário do aparelho incompatível com a abertura. Confira o relógio.');history[shift.openedAt]=shift;}
 if(Object.keys(history).length>3000)throw Error('O histórico do expediente precisa ser arquivado antes de continuar.');
 return {isOpen:requested,...(shift?{settlementShift:shift}:{}),settlementShiftHistory:history};
}

/** A persisted real opening, not the schedule or midnight, defines live competence. */
export function currentOpenShift(settings:ShiftSettings,now:Date):ShiftReceipt|undefined{
 const shift=settings.settlementShift;
 return settings.isOpen===true&&valid(shift)&&shift.closedAt===null&&Number.isFinite(now.getTime())&&Date.parse(shift.openedAt)<=now.getTime()?shift:undefined;
}
export function shiftForNewRecord(settings:ShiftSettings,createdAt:string,now:Date):ShiftReceipt|undefined{
 const shift=currentOpenShift(settings,now);
 const created=Date.parse(createdAt);
 return shift&&Number.isFinite(created)&&created>=Date.parse(shift.openedAt)&&created<=now.getTime()?shift:undefined;
}
export function assertSameOpenShift(expected:ShiftReceipt,actual:ShiftSettings,now:Date):void{
 const shift=currentOpenShift(actual,now);
 if(!shift||shift.date!==expected.date||shift.openedAt!==expected.openedAt)throw Error('O expediente mudou em outro aparelho. Atualize e confira antes de registrar.');
}
