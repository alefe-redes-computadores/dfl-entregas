export type ShiftReceipt={date:string;openedAt:string;closedAt:string|null};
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
/** Real state transition. No inference from hours or routes, no legacy synthetic opening. */
export function transitionShift(previous:ShiftSettings,expected:ShiftSettings,requested:boolean,at:string,date:string):ShiftSettings{
 if(previous.isOpen===requested)return {isOpen:requested,...(previous.settlementShift?{settlementShift:previous.settlementShift}:{}),...(previous.settlementShiftHistory?{settlementShiftHistory:previous.settlementShiftHistory}:{})};
 if(Boolean(previous.isOpen)!==Boolean(expected.isOpen)||previous.settlementShift?.openedAt!==expected.settlementShift?.openedAt||previous.settlementShift?.closedAt!==expected.settlementShift?.closedAt)throw Error('O expediente mudou em outro aparelho. Atualize antes de continuar.');
 const history={...previous.settlementShiftHistory};
 let shift=previous.settlementShift;
 if(valid(shift)&&shift.closedAt)history[shift.openedAt]=shift;
 if(requested)shift={date,openedAt:at,closedAt:null};
 else if(valid(shift)&&shift.closedAt===null){shift={...shift,closedAt:at};if(!valid(shift))throw Error('Horário do aparelho incompatível com a abertura. Confira o relógio.');history[shift.openedAt]=shift;}
 if(Object.keys(history).length>3000)throw Error('O histórico do expediente precisa ser arquivado antes de continuar.');
 return {isOpen:requested,...(shift?{settlementShift:shift}:{}),settlementShiftHistory:history};
}
