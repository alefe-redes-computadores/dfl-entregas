export const OPERATION_CONFIRMATION_EVENT='dfl:operation-confirmation';
export type ConfirmationOptions={title:string;description:string;confirmLabel:string;danger?:boolean;reason?:{label:string;initial:string;maxLength?:number}};
export type ConfirmationRequest=ConfirmationOptions&{resolve:(result:string|null)=>void};
/** An absent host or overlapping prompt is a cancellation, not consent. */
export function requestOperationalConfirmation(options:ConfirmationOptions):Promise<string|null>{
 if(typeof window==='undefined')return Promise.resolve(null);
 return new Promise(resolve=>{
   const event=new CustomEvent<ConfirmationRequest>(OPERATION_CONFIRMATION_EVENT,{cancelable:true,detail:{...options,resolve}});
   if(window.dispatchEvent(event))resolve(null);
 });
}
export async function confirmOperationalAction(options:ConfirmationOptions){return (await requestOperationalConfirmation(options))!==null;}
