// R85: run only inside a disposable, credentials-free copy in GitHub Actions.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const os=require('node:os');
if(process.env.CI!=='true'||process.env.R85_BROWSER_LAB!=='1'||!process.env.RUNNER_TEMP)throw Error('Disposable CI lab required');
const root=process.cwd();
const temp=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP,'r85-browser-'));
const app=path.join(temp,'app');
fs.mkdirSync(app);
const archive=path.join(temp,'source.tar');
execFileSync('git',['archive','--format=tar','-o',archive,'HEAD']);
execFileSync('tar',['-xf',archive,'-C',app]);
fs.rmSync(archive);
fs.symlinkSync(path.join(root,'node_modules'),path.join(app,'node_modules'),'dir');
const patch=(p,s)=>fs.writeFileSync(path.join(app,p),s);
// Real RouteSequenceSheet in disposable archive; only fixture data and synthetic CSS insets.
fs.mkdirSync(path.join(app,'app/r85-inbox-sequence-fixture'),{recursive:true});
patch('app/r85-inbox-sequence-fixture/page.tsx',`'use client';
import {RouteSequenceSheet} from '@/components/routes/RouteSequenceSheet';
const rows=Array.from({length:20},(_,i)=>({id:'fixture-'+i,title:'Parada '+(i+1),neighborhood:'Centro',address:'Rua sintética, '+(i+1),orders:1,locked:false,urgent:false,point:null}));
export default function Fixture(){return <RouteSequenceSheet mode="manual" onMode={()=>{}} routeName="Rota sintética" origin={null} originLabel="Loja" rows={rows} previousIds={[...rows].reverse().map(row=>row.id)} matrix={null} isRoad={false} plan={null} stale={false} busy={false} edited={true} acceptLonger={false} onAcceptLonger={()=>{}} onMove={()=>{}} onStrategy={()=>{}} onApply={()=>{}} onRestore={()=>{}} onRetry={()=>{}} onClose={()=>{}}/>;}`);

// Override only the transport boundary in this disposable archive; production source is untouched.
{
 const p='lib/operation/client/live-health-client.ts',src=fs.readFileSync(path.join(app,p),'utf8');
 const a=src.indexOf('export async function readOwnerDiagnostic'),b=src.indexOf('type Reader=',a);
 if(a<0||b<0)throw Error('LH transport fixture anchor');
 patch(p,src.slice(0,a)+`export async function readOwnerDiagnostic(uid:string,path:string){
 const now=new Date().toISOString();
 if(path.endsWith('scope=health')){sessionStorage.setItem('lh:health-reads',String(Number(sessionStorage.getItem('lh:health-reads')||0)+1));const queue={ok:true,scope:'reverse_queue_only',checkedAt:now,reverseOutbox:{pending:2,processing:1,failed:2,dead_letter:0}};if(sessionStorage.getItem('lh:shared')!=='1')return queue;const at=Date.parse(now),unknown={state:'unknown',observedAt:null,validUntil:null,failures:0,successes:0,incidentOpen:false,confirmation:'none'},good={state:'operational',observedAt:at,validUntil:at+600000,failures:0,successes:1,incidentOpen:false,confirmation:'none'};return {...queue,sharedHealth:{status:'ok',receipt:{ok:true,contract:'dfl.live-health.read',version:1,source:'dfl-site-materialized',checkedAt:at,snapshot:{contract:'dfl.live-health',version:1,services:{server:good,orders:unknown,whatsapp:good,database:unknown,workers:good,sync:good,backups:good}},history:[{scope:'whatsapp',kind:'recovered',at}]}}};}
 if(path.endsWith('deliveryId=dfl-123456789012-lh')){
 const row={eventType:'order.created',state:'sent',fingerprint:'aaaaaaaaaaaaaaaa',createdAt:now,sentAt:now,providerAccepted:true,failureCode:null};
 return {ok:true,scope:'order_audit_only',deliveryId:'dfl-123456789012-lh',providerAudit:{status:'ok',checkedAt:now,sampleLimited:false,customerDeliveryVerified:false,records:[row,{...row,eventType:'order.production',fingerprint:'bbbbbbbbbbbbbbbb',providerAccepted:false},{...row,eventType:'order.ready',fingerprint:'cccccccccccccccc',state:'pending',providerAccepted:false,sentAt:null},{...row,eventType:'order.cancelled',fingerprint:'dddddddddddddddd',state:'suppressed',providerAccepted:false,sentAt:null}]}};
 }
 throw Error('Synthetic scope not authorized');
}
`+src.slice(b));
}
// Only the principal read boundary is substituted in the disposable archive.
// The real SDK stays untouched and unauthenticated; external requests remain blocked.
patch('lib/operation/authenticated-owner.ts',`import {useAppStore} from '@/store/useAppStore';
export function firebaseAuthenticatedUid(){return useAppStore.getState().user?.uid;}
`);
// A03: sem login no laboratório, só a credencial é substituída; o pedido sai e a resposta é simulada na rota.
{
 const p='lib/integration/client/customerIdentity.ts',src=fs.readFileSync(path.join(app,p),'utf8');
 const a="const user=auth.currentUser;if(!user)throw Error('Sessão indisponível.');",b="const token=await user.getIdToken();";
 if(!src.includes(a)||!src.includes(b))throw Error('A03 transport fixture anchor');
 patch(p,src.replace(a,'void auth;').replace(b,"const token='fixture';"));
}
// CI03 fixture only at the transport boundary; the real Firestore tests certify writes.
patch('lib/customer-places-client.ts',`'use client';
import type {CustomerPlace,PlaceDetails,PlaceDestinationLink,PlaceOrderLink} from '@/lib/customer-places';
import {placeUnit,destinationDocumentId,orderDocumentId,placeDocumentId} from '@/lib/customer-places';
import {useAppStore} from '@/store/useAppStore';
const id='place-'+ 'a'.repeat(64);
const snapshot=():PlaceDetails=>{
 const saved=sessionStorage.getItem('r85:places-data');if(saved)return JSON.parse(saved);
 const now=new Date().toISOString(),p:CustomerPlace={id,name:'Residencial Laboratório',street:'Rua Laboratório',number:'1',neighborhood:'Bairro Teste',city:'Cidade Teste',uf:'MG',postal_code:'',maps_link:'https://www.google.com/maps?q=-18.123,-46.123',access_reference:'Entrada pela portaria principal.',aliases:['Residencial anterior'],units:[{id:('unit-'+'a'.repeat(64)),kind:'apartamento',tower:'Torre A',number:'202'},{id:('unit-'+'b'.repeat(64)),kind:'apartamento',tower:'Torre B',number:'202'}],created_at:now,updated_at:now};
 return {place:p,destinations:[{id:('destination-'+'a'.repeat(64)),place_id:id,unit_id:('unit-'+'a'.repeat(64)),customer_id:'fixture-customer',address_id:'addr-primary',address_snapshot:'Rua Laboratório, 1',created_at:now,updated_at:now,history:[]},{id:('destination-'+'b'.repeat(64)),place_id:id,unit_id:('unit-'+'b'.repeat(64)),customer_id:'fixture-homonym',address_id:'addr-primary',address_snapshot:'Rua Laboratório, 1',created_at:now,updated_at:now,history:[]}],orders:[]};
};
const save=(v:PlaceDetails)=>sessionStorage.setItem('r85:places-data',JSON.stringify(v));
export function ownerPlaceRepository(uid:string){
 const assertOwner=()=>{if(useAppStore.getState().user?.uid!==uid)throw Error('Conta mudou');};
 return {
  async list(){assertOwner();return [snapshot().place];},
  async details(placeId:string){assertOwner();const d=snapshot();if(d.place.id!==placeId)throw Error('Local não encontrado.');return d;},
  async create(fields:any){assertOwner();const now=new Date().toISOString(),place={...fields,id:await placeDocumentId(fields),aliases:[],units:[],created_at:now,updated_at:now};save({place,destinations:[],orders:[]});return {place,existing:false};},
  async revise(placeId:string,expected:string,fields:any){assertOwner();const d=snapshot();if(d.place.id!==placeId||d.place.updated_at!==expected)throw Error('Revisão divergente');d.place={...d.place,...fields,aliases:[...d.place.aliases,d.place.name],updated_at:new Date(Date.now()+1000).toISOString()};save(d);return d.place;},
  async binding(customerId:string,addressId:string){assertOwner();return snapshot().destinations.find(l=>l.customer_id===customerId&&l.address_id===addressId)||null;},
  async bind(input:any){assertOwner();const d=snapshot(),now=new Date().toISOString(),u=input.unit?await placeUnit(input.placeId,input.unit):null;if(u&&!d.place.units.some(v=>v.id===u.id))d.place.units.push(u);const link:PlaceDestinationLink={id:await destinationDocumentId(input.customerId,input.addressId),place_id:input.placeId,unit_id:u?.id||'',customer_id:input.customerId,address_id:input.addressId,address_snapshot:input.addressSnapshot,created_at:now,updated_at:now,history:[]};d.destinations=[...d.destinations.filter(v=>!(v.customer_id===input.customerId&&v.address_id===input.addressId)),link];save(d);return link;},
  async linkOrder(placeId:string,bindingId:string,deliveryId:string){assertOwner();const d=snapshot(),b=d.destinations.find(v=>v.id===bindingId)!;const link:PlaceOrderLink={id:await orderDocumentId(deliveryId),place_id:placeId,unit_id:b.unit_id,customer_id:b.customer_id,address_id:b.address_id,address_snapshot:b.address_snapshot,delivery_id:deliveryId,created_at:new Date().toISOString()};d.orders=[...d.orders,link];save(d);return link;}
 };
}
`);
patch('components/auth/AuthGuard.tsx',`'use client';
import {useEffect,useState} from 'react';
import {useAppStore} from '@/store/useAppStore';
import {DFL_SUPERADMIN_UID} from '@/lib/access/roles';
import {auth} from '@/lib/firebase';
// Sessão sintética só para o cartão de previsão pedir a leitura (a resposta é simulada pelo laboratório).
if(typeof window!=='undefined'&&window.sessionStorage.getItem('r85:weather-fixture')==='1')Object.defineProperty(auth,'currentUser',{configurable:true,get:()=>({getIdToken:async()=>'lab'}),set:()=>{}});
import {feedbackWithDetails,toast} from '@/lib/operational-toast';
import {createInboxDraft,saveInboxDay} from '@/lib/delivery-inbox';
import {saoPauloDateKey} from '@/lib/reports/time';
import {routeDepartureSignature as viiSignature} from '@/lib/operation/route-departure-readiness';
export function AuthGuard({children}:{children:React.ReactNode}){
 const [ready,setReady]=useState(false);
 useEffect(()=>{
 // Como o AuthGuard real: os dados de laboratório só entram depois que a cópia local foi lida.
 const inject=()=>{
 const now=new Date().toISOString();
 const day=saoPauloDateKey(new Date(now));
 const delivery=(id:string,origin:string,mode:string,name:string,completed=false)=>({id,origin,fulfillment_mode:mode,customer_name:name,customer_id:'fixture-customer',route_id:mode==='delivery'?'fixture-route':'',value:50,customer_charge:50,completed,payment_method:'pix',is_paid:completed,address_string:'Rua Laboratório, 1',maps_link:'',created_at:now,operational_date:day,completed_at:completed?now:undefined,order_id:id,order_index:0});
 const product=(id:string,name:string,quantity:number)=>({id,name,category:'Bebidas',unit:'un' as const,current_quantity:quantity,minimum_quantity:3,active:true,created_at:now,updated_at:now});
 useAppStore.setState({authLoaded:true,hasHydrated:true,isSyncing:false,syncError:false,initData:async()=>{},user:{uid:DFL_SUPERADMIN_UID,displayName:'Operador Laboratório'} as any,stockProducts:[product('fixture-zero','Refrigerante Fixture Zero',0),product('fixture-ok','Refrigerante Fixture Normal',12)],stockMovements:[],stockSupplies:[],teamMembers:[{id:'fixture-buyer',name:'Comprador Laboratório',role:'compras',active:true,created_at:now,updated_at:now}],stockSuppliers:[{id:'fixture-bakery',name:'Padaria Laboratório',type:'padaria',active:true,created_at:now,updated_at:now}],selectedDate:new Date(now),routes:[{id:'fixture-route',name:'Rota Laboratório',status:'aberta',motoboy_name:'Entregador Laboratório',motoboy_id:'fixture-driver',assembly_member_id:'fixture-buyer',assembly_member_name:'Comprador Laboratório',change_money:0,created_at:now,operational_date:day},...Array.from({length:3},(_,i)=>({id:'fixture-closed-'+i,name:'Histórico Laboratório '+i,status:'fechada',motoboy_name:'Entregador Laboratório',motoboy_id:'fixture-driver',change_money:0,created_at:now,operational_date:day,end_time:new Date(Date.parse(now)-(i+1)*60000).toISOString()}))],deliveries:[delivery('fixture-ifood','ifood','external_delivery','p0d130050829'),{...delivery('fixture-99','food99','external_delivery','Pedido Noventa'),order_id:'123456'},delivery('fixture-keeta','keeta','external_delivery','Pedido Keeta'),{...delivery('fixture-pickup','loja','pickup','Cliente Laboratório',true),preparation_started_at:new Date(Date.parse(now)-120000).toISOString(),pickup_ready_at:new Date(Date.parse(now)-60000).toISOString(),observation:'Observação sintética do pedido'},delivery('fixture-stop','loja','delivery','Cliente Laboratório')] as any,customers:[{id:'fixture-customer',name:'Cliente Laboratório',phone:'34999990000',origin:'loja',avatar:'package-violet'} as any],motoboys:[{id:'fixture-driver',name:'Entregador Laboratório',active:true,avatar:'users-amber'}]});
 if(sessionStorage.getItem('vii:context')){
   const baseRoute=useAppStore.getState().routes[0];
   const street={...baseRoute,started_at:now};
   const built={...baseRoute,id:'vii-built',name:'Pronta VII'};
   const member={...delivery('vii-order','loja','delivery','Cliente rota'),route_id:built.id} as any;
   const prepared={...built,departure_ready_at:now,departure_ready_signature:viiSignature(built,[member]),departure_ready_count:1};
   const mounting={...baseRoute,id:'vii-mount',name:'Montagem VII'};
   useAppStore.setState(state=>({routes:[street],deliveries:[...state.deliveries,member]}));
   window.addEventListener('vii:context-event',(ev)=>{
     const step=(ev as CustomEvent).detail;
     if(step==='technical')useAppStore.setState(state=>({routes:state.routes.map(r=>({...r,updated_at:new Date().toISOString()}))}));
     else useAppStore.setState({routes:step==='solo'?[street]:step==='pair'?[street,prepared]:[street,prepared,mounting]});
   });
 }
 if(sessionStorage.getItem('vii:contact')){
   useAppStore.setState(state=>({deliveries:state.deliveries.map(d=>d.id==='fixture-stop'?{...d,customer_id:'',phone:'',customer_name:'Pessoa Teste'}:d),customers:[...state.customers,
     {id:'vii-a',name:'Pessoa Teste',phone:'34999991234',address:'Rua Laboratório, 1',observation:'Somente A',origin:'loja'},
     {id:'vii-b',name:'Pessoa Teste',address:'Rua Laboratório, 1',origin:'loja'}
   ] as any}));
 }
 window.addEventListener('dfl:lab-completed-mixed',()=>useAppStore.setState(state=>({deliveries:[...state.deliveries,{...delivery('fixture-completed-wpp','loja','pickup','Retirada WPP sintética',true),manual_commercial_channel:'whatsapp',customer_id:'fixture-mixed-wpp',payment_method:'cartao',is_paid:false},{...delivery('fixture-completed-99','food99','external_delivery','Plataforma 99 sintética',true),customer_id:'fixture-mixed-99',payment_method:null,payment_state:'platform_managed',is_paid:false}] as any})),{once:true});
 window.addEventListener('dfl:lab-stop-done',()=>useAppStore.setState(state=>({deliveries:[...state.deliveries,{...delivery('fixture-done-stop','loja','delivery','Parada Baixada',true),address_string:'Rua Concluída, 99',customer_id:''}] as any})),{once:true});
 window.addEventListener('dfl:lab-stop-undone',()=>useAppStore.setState(state=>({deliveries:state.deliveries.filter(d=>d.id!=='fixture-done-stop')})),{once:true});
 window.addEventListener('dfl:lab-confirm-destination',()=>useAppStore.setState(state=>({deliveries:state.deliveries.map(d=>d.id==='fixture-stop'?{...d,maps_link:'https://maps.google.com/?q=-20.3155,-40.3128'}:d),routeDeliveryRevision:(state.routeDeliveryRevision||0)+1})),{once:true});
 window.addEventListener('dfl:lab-completed-restore',()=>useAppStore.setState(state=>({deliveries:state.deliveries.filter(d=>!d.id.startsWith('fixture-completed-'))})),{once:true});
 if(window.sessionStorage.getItem('r15:reallocate')){
   useAppStore.setState(state=>({routes:[...state.routes,{...state.routes[0],id:'fixture-route-b',name:'Rota Destino',motoboy_name:'Carlos Laboratório',started_at:undefined}]}));
 }
 if(window.sessionStorage.getItem('r85:vi-relations')==='1'){
   useAppStore.setState(state=>({
     deliveries:state.deliveries.map(d=>d.id==='fixture-stop'?{...d,customer_id:'fixture-missing-id'}:d),
     stockSupplies:[{id:'vi-purchase-fixture',supplier_id:'fixture-bakery',supplier:'Padaria Laboratório',purchaser_id:'fixture-buyer',purchaser_name:'Comprador Laboratório',occurred_at:now,created_at:now,updated_at:now,status:'recebido',items:[{id:'vi-item',name:'Refrigerante Fixture Normal',quantity:2,unit:'un',stock_product_id:'fixture-ok',total_price:12}],products_amount:12,total_amount:12}]
   }));
 }
 if(window.sessionStorage.getItem('vi:commercial')==='1'){
   const egg={id:'egg',name:'Ovo',price:2};
   useAppStore.setState(state=>({isPrivacyMode:false,deliveries:state.deliveries.map(d=>d.id==='fixture-pickup'?{
     ...d,source_system:'dfl_site',site_order_commercial:{schema_version:1,order_note:'Separar embalagens',items:[{
       id:'burger',name:'Lanche',components:[{id:'side',name:'Batata',quantity:4}],detailsItems:['Batata','Ovo'],quantity:2,unit_price:14,line_total:28,observation:'Sem sal',selected_addons:[egg,egg]
     }],total:28,subtotal:28,discount:0,delivery_fee:0,payment_method_raw:'pix',scheduled:false},value:28,customer_charge:28,
   }:d)}));
 }
 if(window.sessionStorage.getItem('r85:site-edit-identity')==='1'){
   useAppStore.setState(state=>({deliveries:state.deliveries.map(d=>d.id==='fixture-stop'?{...d,source_system:'dfl_site',external_order_id:'site-fixture-20261211'}:d)}));
 }
 if(window.sessionStorage.getItem('r85:edit-order-contact')==='1'){
   useAppStore.setState(state=>({deliveries:state.deliveries.map(d=>d.id==='fixture-stop'?{...d,phone:'34999990000',notify_whatsapp:false,manual_messaging_opt_in_v1:false}:d)}));
 }
 if(window.sessionStorage.getItem('r85:customer-destinations')==='1'){
   useAppStore.setState({customers:[
     {id:'fixture-customer',name:'Cliente Laboratório',phone:'34999990000',origin:'loja',addresses:[{id:'addr-primary',address:'Rua Laboratório, 1',primary:true},{id:'addr-secondary',address:'Rua Laboratório, 2',primary:false}]},
     {id:'fixture-homonym',name:'Cliente Laboratório',phone:'34999990001',origin:'ifood',addresses:[{id:'addr-primary',address:'Rua Laboratório, 1',primary:true}]},
     {id:'fixture-merged',name:'Cliente Laboratório (2)',merged_into:'fixture-customer',address:'Rua Laboratório, 3'},
     ...(window.sessionStorage.getItem('r85:expanded-customer-search')==='1'?Array.from({length:9},(_,i)=>({id:'fixture-expand-'+i,name:'Cliente Expansão '+i,address:'Rua Sintética, '+(i+10)})):[])
   ] as any});
 }
 if(window.sessionStorage.getItem('r85:returns-fixture')==='1'){
   const at=new Date().toISOString(),back=(id:string,name:string,extra:object)=>({...delivery(id,'loja','delivery',name),address_string:'Rua das Tentativas, 120',return_to_store:{attempt_id:'t-'+id,route_id:'fixture-route',at,reason:'customer_absent'},...extra});
   useAppStore.setState(state=>({routes:[...state.routes,{id:'fixture-next',name:'Rota seguinte',status:'aberta',created_at:at} as any],deliveries:[
     back('fixture-return-request','Maria Aparecida Souza',{redelivery_request:{attempt_id:'t-fixture-return-request',version:1,requested_at:at,note:'Estarei em casa depois das 20h',reference:'Portão azul ao lado da padaria',status:'requested',fee_cents:null,fee_state:'none'}}),
     back('fixture-return-paid','João Pago no Pix',{is_paid:true}),
     // Já reentrou na rota: o cartão precisa dizer que é a segunda tentativa.
     {...delivery('fixture-return-resent','loja','delivery','Paula Segunda Ida'),address_string:'Rua das Tentativas, 9',route_id:'fixture-route',delivery_attempts:[{id:'t-resent',at,reason:'customer_absent'}],redispatch:{after_attempt_id:'t-resent',at},redelivery_request:{attempt_id:'t-resent',version:0,requested_at:at,status:'confirmed',fee_cents:null,fee_state:'none',channel:'whatsapp',reference:'Portão verde'}},
   ] as any}));
   // E02/E03: taxa aceita numa entrega que voltou para a rota, para conferir as linhas de dinheiro na tela.
   if(window.sessionStorage.getItem('r85:retry-fee-fixture')==='1')useAppStore.setState(state=>({deliveries:state.deliveries.map(d=>d.id==='fixture-return-resent'?{...d,redelivery_request:{...d.redelivery_request!,fee_state:'accepted',fee_cents:1000}}:d)}));
 }
 if(window.sessionStorage.getItem('r85:empty-home-fixture')==='1'){
   useAppStore.setState({routes:[],deliveries:[],stockSupplies:[]});
 }
 if(window.sessionStorage.getItem('r85:loading-fixture')==='1'){
   useAppStore.setState({customers:[],isSyncing:true,syncError:false});
   window.addEventListener('dfl:lab-empty-failed',()=>useAppStore.setState({isSyncing:false,syncError:true}),{once:true});
   window.addEventListener('dfl:lab-empty-restored',()=>useAppStore.setState({isSyncing:false,syncError:false,customers:[{id:'fixture-customer',name:'Cliente Restaurado',origin:'loja'}]}),{once:true});
 }
 if(window.sessionStorage.getItem('r85:lh-fixture')==='1'){
   window.addEventListener('dfl:lab-feedback',()=>{toast.loading('Salvando teste…',{id:'lab-feedback'});feedbackWithDetails('error','1 confirmada · 1 sem confirmação',{owner:DFL_SUPERADMIN_UID,title:'Resultado do lote',summary:'Confira o registro antes de repetir.',rows:[{label:'Pedido sintético 2',detail:'Confirmação não obtida.'}]},{id:'lab-feedback',duration:15000});},{once:true});
   window.addEventListener('dfl:lab-feedback-short',()=>toast.success('Salvo.',{id:'lab-short'}),{once:true});
   useAppStore.setState(state=>({deliveries:[...state.deliveries,{...delivery('dfl-123456789012-lh','loja','delivery','Cliente Sintético LH'),source_system:'manual',notify_whatsapp:true,manual_messaging_opt_in_v1:true}]}));
 }
 if(window.sessionStorage.getItem('r85:cash-fixture')==='1'){
   const rows=[
     {...delivery('cash-manual','loja','delivery','Cliente Dinheiro A'),customer_id:'cash-a',address_string:'Rua Sintética A, 1',order_index:0,payment_method:'dinheiro',value:63,customer_charge:63,change_for:100,order_id:'CASH001'},
     {...delivery('cash-ifood','ifood','delivery','Cliente Dinheiro B'),customer_id:'cash-b',address_string:'Rua Sintética B, 2',order_index:1,payment_method:'dinheiro',value:31.9,customer_charge:1.9,change_for:5,order_id:'9202',ifood_id:'12189251'}
   ] as any;
   useAppStore.setState(state=>({routes:state.routes.filter(r=>r.id==='fixture-route'),deliveries:rows,isPrivacyMode:false}));
   window.addEventListener('dfl:lab-cash-complete',()=>useAppStore.setState(state=>({deliveries:state.deliveries.map(d=>d.id==='cash-manual'?{...d,completed:true,completed_at:now}:d)})),{once:true});
 }
 if(['1','recorded'].includes(window.sessionStorage.getItem('r85:export-fixture')||'')){
   useAppStore.setState({
     routes:[{id:'export-route',name:'Rota Exportação',status:'fechada',motoboy_id:'export-driver',motoboy_name:'Motoboy Exportação',created_at:now,operational_date:day,started_at:new Date(Date.parse(now)-600000).toISOString(),end_time:now,change_money:0}] as any,
     deliveries:Array.from({length:35},(_,i)=>({...delivery('EX'+String(i+1).padStart(6,'0'),'loja','delivery','Teste '+String(i+1).padStart(2,'0'),true),route_id:'export-route',customer_id:'export-customer-'+i,address_string:'Rua Sintética, '+(i+1),order_index:34-i,completed_at:new Date(Date.parse(now)-(35-i)*1000).toISOString(),order_id:'EX'+String(i+1).padStart(6,'0'),payment_method:'dinheiro',is_paid:false,payment_state:'collect_on_delivery',change_for:50})) as any,
     motoboys:[{id:'export-driver',name:'Motoboy Exportação',active:true,settlement_required:true,payment_rule:{type:'fixed',fixed_amount:100}}],
     motoboyAdjustments:[{id:'export-pickup-adjustment',stock_supply_id:'export-pickup',kind:'extra_service',direction:'addition',description:'Coleta Rota 0 · Padaria Exportação',amount:7,motoboy_id:'export-driver',motoboy_name:'Motoboy Exportação',operational_date:day,status:'pending',created_at:now,updated_at:now}],stockSupplies:[],
     operationalExpenses:(window.sessionStorage.getItem('r85:export-fixture')==='recorded'?[{id:'export-recorded',source_id:'motoboy:export-driver:'+day,motoboy_id:'export-driver',motoboy_name:'Motoboy Exportação',category:'motoboy',description:'Acerto registrado',amount:100,date:day,created_at:now,updated_at:now,settlement_gross_amount:100,settlement_net_payable:107,settlement_route_count:1,settlement_delivery_count:35,settlement_included_collection_ids:[],settlement_adjustments:[{id:'rec-add',direction:'addition',description:'Pedágio do bairro',amount:12},{id:'rec-ded',direction:'deduction',description:'Vale combustível',amount:5}],settlement_cash_in_hand:1750,settlement_cash_collected:1750,settlement_cash_handed_over_amount:1750,settlement_cash_balance:0,settlement_balance_disposition:'zero',settlement_cash_conference_confirmed:true,settlement_carry_forward:false}]:[]) as any,
   });
 }
 if(window.sessionStorage.getItem('r85:fiscal-shopping')==='1'){
   const items=[
     {id:'fiscal-a',name:'Refrigerante Normal fiscal',stock_product_id:'fixture-ok',quantity:3,unit:'un',purchase_quantity:3,purchase_unit:'un',conversion_quantity:1,purchase_unit_price:10.3333,unit_price:10.3333,total_price:31,receipt_evidence:{lines:[1,2],quantity:3,unit:'un',totalCents:3100}},
     {id:'fiscal-b',name:'Refrigerante Zero bonificado',stock_product_id:'fixture-zero',quantity:1,unit:'un',purchase_quantity:1,purchase_unit:'un',conversion_quantity:1,purchase_unit_price:0,unit_price:0,total_price:0,receipt_evidence:{lines:[3],quantity:1,unit:'un',totalCents:0}}
   ];
   const doc={recognized_cents:3100,selected_cents:3100,declared_total_cents:3100,declared_gross_cents:3500,document_discount_cents:0,document_surcharge_cents:0,item_discount_cents:400,item_surcharge_cents:0,unrecognized_count:0,reviewed_products_cents:3100,review_reason:''};
   const common={items,receipt_document:doc,products_amount:31,transport_amount:0,total_amount:31,occurred_at:now,created_at:now,updated_at:now,supplier:'Mercado sintético'};
   useAppStore.setState({stockSupplies:[{...common,id:'fiscal-market',status:'em_compra'},{...common,id:'fiscal-close',status:'recebido'}] as any});
 }
 if(window.sessionStorage.getItem('r85:price-history')==='1'){
   const item={id:'ph-item',name:'Refrigerante Fixture Normal',stock_product_id:'fixture-ok',quantity:2,unit:'un',purchase_quantity:2,purchase_unit:'un',conversion_quantity:1,purchase_unit_price:10,unit_price:10,total_price:20};
   useAppStore.setState({stockSupplies:[{id:'ph-supply',supplier:'Mercado sintético',status:'recebido',items:[item],products_amount:20,transport_amount:0,total_amount:20,occurred_at:now,created_at:now,updated_at:now}] as any});
 }
 const many=Number(window.sessionStorage.getItem('r85:stock-many')||0);
 if(many>0){
   useAppStore.setState({stockProducts:Array.from({length:many},(_,i)=>product('many-'+i,'Item de lote '+String(i+1).padStart(2,'0'),i+1)) as any});
 }
 if(window.sessionStorage.getItem('r85:routes-fixture')){
   const mode=window.sessionStorage.getItem('r85:routes-fixture');
   useAppStore.setState(state=>{const base=state.routes.find(r=>r.id==='fixture-route')!;const open=(id:string,name:string,motoboy:string)=>({...base,id,name,motoboy_name:motoboy,status:'aberta' as const,created_at:now,operational_date:day,started_at:undefined,end_time:undefined});
     return {routes:mode==='none'?[]:mode==='one'?[open('choice-a','Rota 03','Motoboy A')]:[open('choice-a','Rota 03','Motoboy A'),open('choice-b','Rota 04','Motoboy B')],
       deliveries:mode==='none'?[]:[{...delivery('choice-stop','loja','delivery','Cliente Laboratório'),route_id:'choice-a',address_string:'Rua Laboratório, 3 - Guanabara'}] as any};});
 }
 if(window.sessionStorage.getItem('r85:collection-fixture')==='1'){
   useAppStore.setState(state=>({
     stockSupplies:[{id:'fixture-collection',supplier_id:'fixture-bakery',supplier:'Padaria Laboratório',status:'solicitado',occurred_at:now,created_at:now,updated_at:now,items:[],products_amount:0,transport_amount:25,total_amount:25,freight_kind:'motoboy',freight_motoboy_id:'fixture-collector',freight_motoboy_name:'Coletor Laboratório'}],
     stockSuppliers:state.stockSuppliers.map(s=>s.id==='fixture-bakery'?{...s,address:'Rua Laboratório, 1 - Bairro Teste',maps_link:'https://www.google.com/maps?q=-18.123,-46.123'}:s),
     motoboys:[...state.motoboys,{id:'fixture-collector',name:'Coletor Laboratório',active:true,settlement_required:true,payment_rule:{type:'fixed',fixed_amount:100}}]
   }));
 }
 if(window.sessionStorage.getItem('r85:quota-profile')==='1'){
   const supply={id:'quota-profile-pickup',supplier_id:'fixture-bakery',supplier:'Fornecedor Fixo Laboratório',status:'recebido',occurred_at:now,created_at:now,updated_at:now,items:[],products_amount:0,transport_amount:7,total_amount:7,freight_kind:'motoboy',freight_motoboy_id:'quota-profile-driver',freight_motoboy_name:'Motoboy Fixo Laboratório',freight_posted_at:now,freight_posting_id:'purchase-freight-quota-profile-pickup',freight_operational_date:day};
   const adjustment={id:supply.freight_posting_id,stock_supply_id:supply.id,kind:'extra_service',direction:'addition',description:'Coleta Rota 0 · '+supply.supplier,amount:7,motoboy_id:supply.freight_motoboy_id,motoboy_name:supply.freight_motoboy_name,operational_date:day,status:'pending',created_at:now,updated_at:now};
   useAppStore.setState({routes:[],deliveries:[],stockSupplies:[supply],motoboyAdjustments:[adjustment],operationalExpenses:[],motoboys:[{id:supply.freight_motoboy_id,name:supply.freight_motoboy_name,type:'fixo',active:true,settlement_required:true,payment_rule:{type:'fixed_plus_variable',fixed_amount:100,threshold:15,extra_fee:7}}],stockSuppliers:[{id:'fixture-bakery',name:'Fornecedor Fixo Laboratório',type:'padaria',active:true,address:'Rua Laboratório, 1',created_at:now,updated_at:now}]} as any);
 }
 if(window.sessionStorage.getItem('r85:collection-home')==='1'){
   useAppStore.setState(state=>({
     routes:[],deliveries:[],
     stockSuppliers:state.stockSuppliers.map(s=>s.id==='fixture-bakery'?{...s,address:'Rua Laboratório, 1',maps_link:'https://www.google.com/maps?q=-18.123,-46.123'}:s),
     stockSupplies:[
       {id:'home-collection',supplier_id:'fixture-bakery',supplier:'Padaria Laboratório',status:'solicitado',occurred_at:now,created_at:now,updated_at:now,items:[],products_amount:0,transport_amount:7,total_amount:7,freight_kind:'motoboy',freight_motoboy_id:'fixture-driver',freight_motoboy_name:'Entregador Laboratório'},
       {id:'home-collection-done',supplier_id:'fixture-bakery',supplier:'Coleta concluída teste',status:'recebido',occurred_at:now,created_at:now,updated_at:now,items:[],products_amount:0,transport_amount:8,total_amount:8,freight_kind:'motoboy',freight_motoboy_id:'fixture-driver',freight_motoboy_name:'Entregador Laboratório',freight_posted_at:now}
     ]
   }));
 }
 if(window.sessionStorage.getItem('r85:p0-first-delivery')==='1'){
   const route=useAppStore.getState().routes.find(r=>r.id==='fixture-route')!;
   useAppStore.setState({routes:[route,{...route,id:'fixture-empty-route',name:'Rota Vazia P0'}],deliveries:[]});
   window.addEventListener('dfl:lab-first-delivery',()=>useAppStore.setState({deliveries:[delivery('fixture-stop','loja','delivery','Cliente Laboratório') as any]}),{once:true});
 }
 if(sessionStorage.getItem('vi:commercial')==='1'){
   const overnight={active:true,shifts:[{start:'18:00',end:'02:00'}]};
   useAppStore.setState(state=>({
     customers:[...state.customers,{id:'duplicate-b',name:'Maria Oliveira',phone:'34999995555',address:'Rua B, 2',origin:'loja'},{id:'duplicate-a',name:'Maria Oliveira',phone:'34999995555',address:'Rua A, 1',origin:'loja'}] as any,
     storeSettings:{...state.storeSettings,schedule:{1:overnight},holidaysOverrides:{'2030-02-12':{date:'2030-02-12',...overnight}}} as any,
     deliveries:state.deliveries.map(d=>d.id==='fixture-ifood'?{...d,ifood_id:'12345678',confirmation_code:'1234'}:d),
     ifoodPendingConfirmations:[1,2,3].map(i=>({id:'pending-'+i,customer_name:'Cliente '+i,order_id:String(9000+i),ifood_id:String(12345677+i),confirmation_code:i===3?'':String(1233+i),status:'pending',created_at:now})) as any
   }));
   const drafts=['12345681','12345682','12345678'].map((id,index)=>createInboxDraft({orderId:String(8100+index),ifoodId:id,customerName:'Pedido teste '+index,address:'Rua '+index,customerCharge:'20,00',value:'20,00',paymentMethod:index===1?'':'pix',drinks:[],observations:[]} as any,'Pedido '+index,day,useAppStore.getState().deliveries,index,'ifood'));
   saveInboxDay({version:1,dayKey:day,drafts});
 }
 setReady(true);
 };
 if(useAppStore.persist.hasHydrated()){inject();return;}
 return useAppStore.persist.onFinishHydration(inject);
 },[]);
 return ready?<>{children}</>:<p>Fixture isolada</p>;
}`);
for(const [file,name,def] of [['components/ClientInit.tsx','ClientInit',true],['components/NativeRuntime.tsx','NativeRuntime',false],['components/pwa/PwaRuntime.tsx','PwaRuntime',false],['components/StoreAutomation.tsx','StoreAutomation',false],['components/RouteOperations.tsx','RouteOperations',false],['components/SiteOrderNotificationWatcher.tsx','SiteOrderNotificationWatcher',false],['components/operation/ConnectivityRecovery.tsx','ConnectivityRecovery',false]]){
 patch(file,`'use client';\nexport ${def?'default ':''}function ${name}(){return null;}\n`);
}
// O servidor de desenvolvimento reinicia ao chegar a 80% do heap e derruba a navegação em curso.
// Sem opção, o Next reserva 50% da memória da máquina; o laboratório completo precisa de mais.
const env={NODE_OPTIONS:'--max-old-space-size='+Math.floor(require('node:os').totalmem()/1048576*0.75),PATH:process.env.PATH,HOME:process.env.HOME,CI:'true',NODE_ENV:'development',NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_FIREBASE_API_KEY:'fixture-not-a-real-key',NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:'fixture.invalid',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'demo-r85-fixture',NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:'fixture.invalid',NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:'1234567890',NEXT_PUBLIC_FIREBASE_APP_ID:'1:1234567890:web:fixture'};
const port=31385,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port',String(port)],{cwd:app,env,stdio:['ignore','pipe','pipe']});
let log='';server.stdout.on('data',d=>{log+=d;process.stdout.write(d)});server.stderr.on('data',d=>{log+=d;process.stderr.write(d)});
const artifacts=path.join(root,'r85-browser-evidence');fs.mkdirSync(artifacts,{recursive:true});
// Ausência de rolagem lateral não basta: dinheiro numa linha, ação do cabeçalho junto do título e fim alcançável.
async function assertLayoutConformance(page,url){
  const broken=await page.evaluate(()=>{
    const problems=[];
    for(const el of document.querySelectorAll('main p,main span,main strong,main b,main div')){
      if(el.children.length||!/^\s*[-+]?\s*R\$\s?[\d.]+,\d{2}\s*$/.test(el.textContent||''))continue;
      const range=document.createRange();range.selectNodeContents(el);
      const rows=new Set([...range.getClientRects()].filter(r=>r.width>0).map(r=>Math.round(r.top/4)));
      if(rows.size>1)problems.push('money split: '+el.textContent.trim());
    }
    const title=document.querySelector('.dfl-page h1');
    const header=title?.parentElement?.parentElement;
    if(header){const t=title.parentElement.getBoundingClientRect();
      for(const button of header.querySelectorAll('button')){const r=button.getBoundingClientRect();if(r.width&&r.top>=t.bottom-1)problems.push('header action on a second row: '+(button.getAttribute('aria-label')||button.textContent));}}
    return problems;
  });
  assert.deepEqual(broken,[],'layout conformance on '+url);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  const covered=await page.evaluate(()=>{
    const nav=[...document.querySelectorAll('nav')].find(n=>[n,n.parentElement].some(e=>e&&getComputedStyle(e).position==='fixed'));
    if(!nav)return 0;
    let low=0;for(const el of document.querySelectorAll('main button,main a,main p,main input')){
      if(el.closest('details:not([open])')&&!el.closest('summary'))continue;
      const r=el.getBoundingClientRect();if(r.height>1&&getComputedStyle(el).visibility!=='hidden')low=Math.max(low,r.bottom);}
    return Math.max(0,Math.round(low-nav.getBoundingClientRect().top));
  });
  assert.equal(covered,0,'last item hidden behind the bottom navigation on '+url);
  await page.evaluate(()=>window.scrollTo(0,0));
}
(async()=>{
const {chromium}=require(path.join(process.env.RUNNER_TEMP,'r85-playwright','node_modules','playwright'));
let browser;
try{
 for(let i=0;i<90&&!log.includes('Ready');i++){if(server.exitCode!==null)throw Error('Next exited');await new Promise(r=>setTimeout(r,1000));}
 browser=await chromium.launch({headless:true});
 for(const width of [320,360,390,412,430]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block',timezoneId:'America/Sao_Paulo'});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===base?route.continue():route.abort('blockedbyclient')});
  const page=await ctx.newPage();page.setDefaultTimeout(25000);page.setDefaultNavigationTimeout(90000);
  // Independent scenarios must not overwrite the real shared local draft key.
  async function isolatedFormPage(){
    const isolated=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block',timezoneId:'America/Sao_Paulo'});
    await isolated.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort('blockedbyclient'));
    const fixture=await isolated.newPage();fixture.setDefaultTimeout(25000);fixture.setDefaultNavigationTimeout(90000);
    return {fixture,close:()=>isolated.close()};
  }

  if(width===320){
    const fixture=await isolatedFormPage(),f=fixture.fixture;
    try{
      await f.goto(base+'/r85-inbox-sequence-fixture',{waitUntil:'domcontentloaded',timeout:120000});
      const dialog=f.getByRole('dialog',{name:'Sequência da rota'});await dialog.waitFor();
      for(const inset of [0,24,64]){
        const result=await dialog.evaluate((node,inset)=>{
          document.documentElement.dataset.dflPlatform='android';
          document.documentElement.style.setProperty('--dfl-safe-bottom',inset+'px');
          const header=node.querySelector('header'),footer=node.querySelector('footer'),body=header.nextElementSibling;
          const before=body.scrollTop;body.scrollTop=body.scrollHeight;
          const rect=footer.getBoundingClientRect(),b=body.getBoundingClientRect(),button=footer.querySelector('button:last-child').getBoundingClientRect();
          return {padding:parseFloat(getComputedStyle(footer).paddingBottom),bottom:rect.bottom,bodyBottom:b.bottom,footerTop:rect.top,buttonBottom:button.bottom,viewport:innerHeight,scrolled:body.scrollTop>before,overflow:body.scrollHeight>body.clientHeight};
        },inset);
        assert.equal(result.padding,10+Math.max(inset,48),'inset applied once, not added to fallback');
        assert(result.bodyBottom<=result.footerTop+1&&result.buttonBottom<=result.viewport-Math.max(inset,48)+1&&result.bottom<=result.viewport+1,'buttons outside simulated navigation and no body overlap');
        assert(result.overflow,'long route body scrollable');
        if(inset===0)assert(result.scrolled,'actual internal scroll');
        await f.screenshot({path:path.join(artifacts,'route-sequence-android-simulated-'+inset+'.png')});
      }
      console.log('UX-RES-03 actual component browser layout with simulated Android insets PASS; physical WebView not certified');
    }finally{await fixture.close();}
  }
  page.on('pageerror',error=>console.error('R85_BROWSER_PAGE_ERROR',error.stack||error.message));
  const perfStart=process.hrtime.bigint();
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
  const commercial=page.getByRole('heading',{name:'Pedidos na loja'}).locator('xpath=ancestor::section[1]');
  await commercial.getByText('1 iFood',{exact:true}).waitFor();
  const fixtureReadyMs=Number(process.hrtime.bigint()-perfStart)/1e6;
  const browserMetrics=await page.evaluate(()=>{const nav=performance.getEntriesByType('navigation')[0];const resources=performance.getEntriesByType('resource');return {domContentLoadedMs:nav?.domContentLoadedEventEnd??null,responseEndMs:nav?.responseEnd??null,resources:resources.length,transferBytes:resources.reduce((s,r)=>s+r.transferSize,0),decodedBytes:resources.reduce((s,r)=>s+r.decodedBodySize,0)};});
  fs.writeFileSync(path.join(artifacts,'guardian-iv-home-'+width+'.json'),JSON.stringify({width,fixtureReadyMs,browserMetrics,scope:'R85 Next dev synthetic fixture; includes dev compilation; auth/sync/native lifecycle stubbed; one observation per width, not production startup'},null,2));
  // Previsão no Início: leitura sintética, com o Ligeiro apontando a chuva.
  {
    const weather=await isolatedFormPage();
    await weather.fixture.addInitScript(()=>window.sessionStorage.setItem('r85:weather-fixture','1'));
    await weather.fixture.route('**/api/weather?**',route=>{const at=Date.now();return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({status:'ok',stale:false,report:{city:'Cidade de Laboratório',tempC:24,condition:'Parcialmente nublado',raining:false,maxC:28,minC:19,source:'WeatherAPI.com',fetchedAt:at,hours:[1,2,3,4].map(i=>({at:at+i*3600000,rainChance:i>1?80:30,tempC:23}))}})});});
    await weather.fixture.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
    const card=weather.fixture.getByRole('region',{name:'Previsão do tempo'});
    await card.getByText('24°C',{exact:true}).waitFor();
    await card.getByText('Prepare sua operação para a chuva',{exact:true}).waitFor();
    assert(await weather.fixture.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'weather card without horizontal overflow');
    await card.scrollIntoViewIfNeeded();
    await card.screenshot({path:path.join(artifacts,'weather-home-'+width+'.png')});
    await weather.close();
  }
  const calendarTrigger=page.getByRole('button',{name:/toque para escolher a data/i});
  await calendarTrigger.click();
  const calendar=page.getByRole('dialog',{name:'Calendário operacional'});
  await calendar.getByRole('button',{name:'Hoje',exact:true}).click();
  await calendar.waitFor({state:'hidden'});
  assert.equal(await page.getByRole('button',{name:/toque para escolher a data/i}).count(),1,'operational calendar retains direct selection');
  await commercial.getByText('1 99Food',{exact:true}).waitFor();
  await commercial.getByText('1 Keeta',{exact:true}).waitFor();
  await commercial.getByText('Cliente iFood',{exact:true}).waitFor();
  assert.equal(await commercial.getByText('p0d130050829',{exact:true}).count(),0);
  await commercial.getByText('Entrega iFood',{exact:true}).waitFor();
  const completed=page.getByRole('region',{name:'Pedidos da loja concluídos'});
  await completed.getByRole('button',{name:/Pedidos concluídos/}).click();
  await completed.locator('[data-origin-id="store"]').getByText('LOJA',{exact:true}).waitFor();
  await completed.getByText(/Pix · Pago/).waitFor();
  const completedFilters=completed.getByRole('group',{name:'Filtrar concluídos por origem'});
  assert.equal(await completedFilters.count(),0,'single-channel section does not repeat its own context');
  await page.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-completed-mixed')));
  await completedFilters.waitFor();
  assert.equal(await completedFilters.getByRole('button',{name:/iFood|Keeta|Retiradas|Outros/}).count(),0,'no absent or redundant categories');
  await completedFilters.getByRole('button',{name:/WhatsApp/}).click();
  await completed.getByText('Retirada WPP sintética',{exact:true}).waitFor();
  assert.equal(await completed.getByText('Plataforma 99 sintética',{exact:true}).count(),0);
  const reviewFilter=completed.getByRole('button',{name:'Filtrar recebimentos a conferir'});
  await reviewFilter.click();
  await completed.getByText('Retirada WPP sintética',{exact:true}).waitFor();
  await completedFilters.getByRole('button',{name:/99Food/}).click();
  await completed.getByText('Nenhum pedido neste filtro.').waitFor();
  await completed.getByRole('button',{name:'Ver todos desta origem'}).click();
  await completed.getByText('Recebimento pela plataforma',{exact:true}).waitFor();
  assert(await reviewFilter.isDisabled(),'platform payment is not local review');
  await completedFilters.getByRole('button',{name:/Todos/}).click();
  await page.screenshot({path:path.join(artifacts,'one-experience-completed-origin-'+width+'.png')});
  await page.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-completed-restore')));
  await completedFilters.waitFor({state:'hidden'});
  await completed.getByText(/Pix · Pago/).waitFor();
  await page.screenshot({path:path.join(artifacts,'home-'+width+'.png'),fullPage:true});
  const completedOrder=completed.getByRole('button',{name:/Cliente Laboratório/});
  // Center the real target so Playwright does not need to recenter a partially
  // visible button behind a fixed mobile header/footer during its click.
  await completedOrder.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
  await completedOrder.scrollIntoViewIfNeeded();
  const homeScroll=await page.evaluate(()=>window.scrollY);
  assert(homeScroll>100,'long Home fixture must actually scroll');
  // Ensure scroll event was recorded before the route transition.
  await page.waitForFunction(y=>Math.abs(Number(sessionStorage.getItem('dfl:r78:scroll:/'))-y)<4,homeScroll);
  // Independently observe the real trusted click before React navigation runs.
  // Do not write the app's scroll storage from the test.
  await completedOrder.evaluate(el=>{
    delete window.__r85ObservedDeparture;
    el.addEventListener('click',event=>{
      if(event.isTrusted)window.__r85ObservedDeparture={y:window.scrollY,path:location.pathname};
    },{capture:true,once:true});
  });
  await completedOrder.click();
  await page.waitForURL(u=>u.pathname==='/entregas/details'&&u.searchParams.get('id')==='fixture-pickup');
  const {departureScroll,observed}=await page.evaluate(()=>({departureScroll:Number(sessionStorage.getItem('dfl:r85:departure-scroll:/')),observed:window.__r85ObservedDeparture}));
  console.log('R85_SCROLL_CAPTURE',JSON.stringify({width,homeScroll,departureScroll,observed}));
  assert(observed&&observed.path==='/'&&observed.y>100,'trusted navigation click must originate from scrolled Home');
  assert(departureScroll>100&&Math.abs(departureScroll-homeScroll)<100,'navigation captures the actual scrolled origin');
  assert(Math.abs(departureScroll-observed.y)<4,'departure storage must match the independently observed click position');
  await page.getByRole('heading',{name:'Cliente Laboratório'}).waitFor();
  await page.getByRole('region',{name:'Observações do pedido'}).getByText('Observação sintética do pedido').waitFor();
  await page.locator('#order-tab-cliente').click();
  await page.getByRole('button',{name:'Experiência positiva',exact:true}).click();
  const reviewDialog=page.getByRole('dialog',{name:'Registrar experiência ou ocorrência'});
  await reviewDialog.waitFor();
  assert.equal(await reviewDialog.getByRole('group',{name:'Categoria da experiência'}).getByRole('button',{name:/Positiv/}).getAttribute('aria-pressed'),'true');
  assert(await reviewDialog.getByRole('button',{name:'Salvar registro',exact:true}).isDisabled(),'empty factual reason cannot be saved');
  await page.screenshot({path:path.join(artifacts,'one-experience-review-'+width+'.png')});
  assert.equal(await reviewDialog.getByText('Situação do acompanhamento',{exact:true}).count(),0);
  const fact=reviewDialog.locator('textarea');
  await fact.fill('Educado');
  assert.match(await reviewDialog.locator('#review-length').innerText(),/Faltam 5/);
  await page.screenshot({path:path.join(artifacts,'vii-positive-short-'+width+'.png')});
  await reviewDialog.getByRole('button',{name:'Informativo',exact:true}).click();
  assert.equal(await fact.inputValue(),'Educado');
  await reviewDialog.getByText('Situação do acompanhamento',{exact:true}).waitFor();
  await fact.fill('Contato    confirmado');
  assert(await reviewDialog.getByRole('button',{name:'Salvar registro',exact:true}).isEnabled());
  await reviewDialog.getByRole('button',{name:'Fechar registro'}).click();
  await reviewDialog.waitFor({state:'hidden'});
  await page.locator('#order-tab-mensagens').click();
  await page.getByText('Início do preparo',{exact:true}).waitFor();
  await page.getByText('Pronto para retirada',{exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'pickup-timeline-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await completed.locator('[data-origin-id="store"]').getByText('LOJA',{exact:true}).waitFor();
  try{await page.waitForFunction(y=>Math.abs(window.scrollY-y)<24,departureScroll);}catch(error){console.error('R85_SCROLL_RESTORE',await page.evaluate(()=>({actual:window.scrollY,height:document.documentElement.scrollHeight,stored:sessionStorage.getItem('dfl:r78:scroll:/')})),{homeScroll,departureScroll});throw error;}
  const route=page.locator('[data-dfl-op-route="true"]');
  const routeHeader=route.getByRole('button',{name:/Rota Laboratório.*detalhes da rota/});
  if(await routeHeader.getAttribute('aria-expanded')!=='true')await routeHeader.click();
  const stopFilters=route.getByRole('group',{name:'Filtrar paradas da rota'});
  await route.locator('[data-dfl-origin-rail="store"]').first().waitFor();
  assert.equal(await stopFilters.count(),0,'nothing completed: three filters would show the same list');
  await page.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-stop-done')));
  await stopFilters.getByRole('button',{name:/Concluídas/}).click();
  await route.getByText('Parada Baixada').first().waitFor();
  await stopFilters.getByRole('button',{name:/Pendentes/}).click();
  await route.getByText('Parada Baixada').first().waitFor({state:'hidden'});
  await route.locator('[data-dfl-origin-rail="store"]').waitFor();
  await stopFilters.getByRole('button',{name:/Todas/}).click();
  await page.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-stop-undone')));
  await stopFilters.waitFor({state:'detached'});
  const compactHeader=route.locator('[data-dfl-route-header]');
  assert.equal(await compactHeader.getByText(/paradas concluídas/).count(),0,'RT01-R3 permanent header does not duplicate completion metrics');
  assert.equal(await compactHeader.locator('[data-dfl-route-revenue]').count(),1,'RT01-R3 keeps commercial value');
  assert.equal(await route.getByRole('progressbar',{name:/Progresso da rota/}).count(),0,'mounting route does not show artificial zero progress');
  const shortcuts=route.locator('[data-dfl-route-tools-r4]');
  const toolbar=shortcuts.getByRole('button',{name:'Ferramentas da rota',exact:true});
  assert.equal(await toolbar.count(),1,'one consolidated toolbar');
  assert.equal(await toolbar.getAttribute('aria-expanded'),'false','toolbar initially collapsed');
  assert.equal(await route.getByRole('navigation',{name:'Atalhos da rota'}).count(),0,'no redundant upper toolbar');
  assert.equal(await route.getByRole('button',{name:'Motoboy Entregador Laboratório',exact:true}).count(),1,'one driver profile by real ID');
  const rail=route.locator('[data-dfl-origin-rail="store"]');
  await rail.waitFor();
  assert.equal(Math.round((await rail.boundingBox()).width),3,'local Loja has a three-pixel commercial rail');
  assert.equal(await rail.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(52, 211, 153)','Loja is green, not Site blue');
  assert.equal(await route.locator('[data-dfl-route-departure="true"]').count(),1,'one primary departure action');
  await route.getByRole('button',{name:'Conferir saída',exact:true}).waitFor();
  assert.equal(await route.getByRole('button',{name:'Ver detalhes da rota',exact:true}).count(),0,'route details are contextual, not another permanent CTA');
  await page.screenshot({path:path.join(artifacts,'rt01-r3-'+width+'.png'),fullPage:true});
  const cardBox=await rail.boundingBox(),toolBox=await toolbar.boundingBox(),departureBox=await route.locator('[data-dfl-route-departure="true"]').boundingBox();
  assert(cardBox.y+cardBox.height<=toolBox.y&&toolBox.y+toolBox.height<=departureBox.y,'RT01-R4 tools between order list and primary departure');
  // RT03/F: validate reversible preparation without dispatching a real route.
  {
    await route.getByRole('button',{name:'Conferir saída',exact:true}).click();
    const dialog=page.locator('[role="dialog"][aria-labelledby="route-departure-title"]');
    await dialog.waitFor();
    const progress=dialog.getByRole('progressbar',{name:'Itens conferidos'});
    const tasks=dialog.getByRole('checkbox');
    const count=await tasks.count();
    assert(count>0);
    assert.equal(await progress.getAttribute('aria-valuemax'),String(count));
    const prepare=dialog.getByRole('button',{name:'Salvar conferência para sair depois'});
    assert.equal(await prepare.count(),0,'incomplete check offers only partial save');
    assert(await dialog.getByRole('button',{name:'Salvar conferência parcial'}).isVisible());
    assert(await dialog.getByRole('button',{name:'Iniciar rota',exact:true}).isDisabled());
    await page.screenshot({path:path.join(artifacts,'rt03-pending-'+width+'.png')});
    for(let n=0;n<count;n++) if(!await tasks.nth(n).isChecked()) await tasks.nth(n).click();
    assert.equal(await progress.getAttribute('aria-valuenow'),String(count));
    assert(await prepare.isEnabled());
    // Cenário A: requisitos incompletos/destino pendente mantém saída bloqueada com motivo claro.
    const blockedStart=dialog.getByRole('button',{name:/^(?:Confirme \d+ destinos? antes de sair|Tudo conferido · Iniciar rota)$/});
    await blockedStart.waitFor();
    if(/Confirme /.test(await blockedStart.textContent()||'')){
      assert(await blockedStart.isDisabled(),'F07: unconfirmed destination keeps departure disabled');
      // Cenário B: satisfeito o destino obrigatório, o alerta desaparece e o checklist é reconferido.
      await page.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-confirm-destination')));
      await dialog.getByText(/Confirme a localização de/).waitFor({state:'hidden',timeout:10000});
      const nextCount=await tasks.count();
      for(let n=0;n<nextCount;n++) if(!await tasks.nth(n).isChecked()) await tasks.nth(n).click();
    }
    const start=dialog.getByRole('button',{name:'Tudo conferido · Iniciar rota',exact:true});
    await start.waitFor({timeout:15000});
    assert(await start.isEnabled(),'RT03: satisfied checklist and destination enables departure');
    await start.scrollIntoViewIfNeeded();
    await progress.evaluate(async bar=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      await Promise.all(bar.firstElementChild.getAnimations().map(a=>a.finished));
      if(Math.abs(bar.firstElementChild.getBoundingClientRect().width-bar.clientWidth)>1)throw Error('RT03: completed bar is not full');
    });
    await page.screenshot({path:path.join(artifacts,'rt03-ready-'+width+'.png')});
    await tasks.first().click();
    assert.equal(await progress.getAttribute('aria-valuenow'),String(count-1));
    assert.equal(await prepare.count(),0,'incomplete check offers only partial save');
    assert(await dialog.getByRole('button',{name:'Salvar conferência parcial'}).isVisible());
    assert(await dialog.getByRole('button',{name:'Iniciar rota',exact:true}).isDisabled());
    await dialog.getByRole('button',{name:'Fechar checklist'}).click();
    await dialog.waitFor({state:'hidden'});
  }
  await toolbar.click();
  const intelligenceRow=route.getByRole('button',{name:/Inteligência da rota/});
  await intelligenceRow.waitFor();
  assert.equal(await route.getByRole('button',{name:/Organizar entregas/}).count(),0,'single stop has no sequence to reorder');
  await route.getByRole('region',{name:'Ferramentas e compartilhamento'}).getByRole('button',{name:/Enviar rota/}).waitFor();
  await route.getByRole('region',{name:'Ferramentas e compartilhamento'}).getByRole('button',{name:'Ver detalhes da rota',exact:true}).waitFor();
  assert.equal(await intelligenceRow.count(),1,'intelligence and sharing coexist in same accordion');
  await page.screenshot({path:path.join(artifacts,'op10-sequence-'+width+'.png'),fullPage:true});
  await toolbar.click();
  assert.equal(await intelligenceRow.count(),0,'route tools hidden when collapsed');
  assert.equal(await route.getByRole('region',{name:'Ferramentas e compartilhamento'}).count(),0,'sharing hidden when collapsed');
  assert.equal(await shortcuts.getByRole('button',{name:'Motoboy e acerto'}).count(),0,'no intermediate driver panel');
  await route.getByRole('button',{name:'Motoboy Entregador Laboratório',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/motoboys/details'&&u.searchParams.get('id')==='fixture-driver');
  await page.getByRole('button',{name:'Voltar para motoboys'}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await route.getByRole('button',{name:'Abrir ficha do pedido',exact:true}).waitFor();
  assert.equal(await route.getByRole('button',{name:'Abrir ficha do pedido',exact:true}).count(),1);
  await page.getByRole('button',{name:'Filtrar por motoboy',exact:true}).click();await page.getByRole('option',{name:/^Entregador Laboratório/}).click();
  const driverActions=page.getByRole('navigation',{name:'Ações do motoboy filtrado'});
  await driverActions.getByRole('button',{name:/Perfil/}).waitFor();
  await driverActions.getByText('Sem recibo carregado',{exact:true}).waitFor();
  await driverActions.getByText(/^Rotas? realizadas?$/).waitFor();
  await driverActions.getByRole('button',{name:'Conferir acerto',exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'ctx02-driver-'+width+'.png'),fullPage:true});
  assert.equal(await route.getByRole('button',{name:'Consultar acerto'}).count(),0,'no duplicate settlement shortcut when driver filtered');
  await driverActions.getByRole('button',{name:/Perfil/}).click();
  await page.waitForURL(u=>u.pathname==='/motoboys/details'&&u.searchParams.get('id')==='fixture-driver');
  await page.getByRole('button',{name:'Voltar para motoboys'}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await driverActions.getByRole('button',{name:/Perfil/}).waitFor();
  await page.getByRole('button',{name:'Filtrar por motoboy',exact:true}).click();await page.getByRole('option',{name:/^Toda a equipe/}).click();
  await routeHeader.waitFor();
  if(await routeHeader.getAttribute('aria-expanded')!=='true')await routeHeader.click();
  // Toque em área livre abre a ficha sem expandir; arraste à direita expande sem navegar.
  const surface=route.locator('[data-dfl-op-surface="true"]').first();
  const expandedBefore=await surface.getByRole('button',{name:'Expandir detalhes da parada'}).count();
  await surface.click({position:{x:24,y:70}});
  await page.waitForURL(u=>u.pathname==='/entregas/details'&&u.searchParams.get('id')==='fixture-stop');
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await routeHeader.waitFor();
  if(await routeHeader.getAttribute('aria-expanded')!=='true')await routeHeader.click();
  assert.equal(await surface.getByRole('button',{name:'Expandir detalhes da parada'}).count(),expandedBefore,'tap does not expand the stop');
  if(expandedBefore){
    await surface.scrollIntoViewIfNeeded();
    const box=await surface.boundingBox(),cdp=await page.context().newCDPSession(page);
    let y=box.y+Math.min(70,box.height/2);const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x,y}]});
    // Arraste vertical (rolagem) não expande nem abre a ficha.
    await touch('touchStart',box.x+24);
    for(let step=1;step<=6;step++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+24+step*4,y:y-step*14}]});
    await touch('touchEnd');
    await page.waitForTimeout(500);
    assert.equal(await surface.getByRole('button',{name:'Expandir detalhes da parada'}).count(),expandedBefore,'vertical scroll does not expand');
    assert.equal(new URL(page.url()).pathname,'/','vertical scroll does not open the order');
    await surface.scrollIntoViewIfNeeded();
    // O arraste vertical deixa inércia: o gesto horizontal só começa com a página parada.
    for(let previous=-1,current=await page.evaluate(()=>window.scrollY);previous!==current;){previous=current;await page.waitForTimeout(250);current=await page.evaluate(()=>window.scrollY);}
    // O cabeçalho é fixo: "visível se preciso" deixava o topo do cartão atrás dele e o toque caía no cabeçalho.
    await surface.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
    Object.assign(box,await surface.boundingBox());
    y=box.y+Math.min(70,box.height/2);
    assert(await surface.evaluate((node,[x,yy])=>node.contains(document.elementFromPoint(x,yy)),[box.x+24,y]),'the swipe starts on the stop card, not on an overlay');
    await page.evaluate(()=>{window.__touches=[];for(const n of ['touchstart','touchmove','touchend','touchcancel'])document.addEventListener(n,e=>window.__touches.push(n.slice(5)+(e.cancelable?'':'!')),{capture:true,passive:true});});
    await touch('touchStart',box.x+24);
    for(let step=1;step<=8;step++)await touch('touchMove',box.x+24+step*20);
    await touch('touchEnd');
    // Se o arraste não expandir, registra o que o navegador entregou antes de falhar.
    await surface.getByRole('button',{name:'Minimizar esta parada'}).waitFor({state:'attached'}).catch(async error=>{
      console.log('SWIPE_DIAGNOSTIC',JSON.stringify({width,box,y,...await page.evaluate(([x,yy])=>{const hit=document.elementFromPoint(x,yy);return {scrollY:window.scrollY,events:window.__touches,inSurface:!!hit?.closest('[data-dfl-op-surface="true"]'),blocked:!!hit?.closest('[data-no-card-swipe="true"],a,input'),hit:hit?.outerHTML.slice(0,200)};},[box.x+24,y])}));
      throw error;
    });
    assert.equal(new URL(page.url()).pathname,'/','swipe does not open the order');
    await page.waitForTimeout(400);
    await surface.getByRole('button',{name:'Minimizar esta parada'}).focus();
    await page.keyboard.press('Enter');
    await surface.getByRole('button',{name:'Expandir detalhes da parada'}).waitFor();
    await cdp.detach();
  }
  await route.getByRole('button',{name:'Abrir ficha do pedido',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/entregas/details'&&u.searchParams.get('id')==='fixture-stop');
  await page.getByRole('heading',{name:'Cliente Laboratório'}).waitFor();
  const orderUrl=new URL(page.url());
  const driverLink=page.getByRole('button',{name:/Motoboy Entregador Laboratório/});
  await driverLink.waitFor();
  assert.equal(await driverLink.locator('[data-profile-icon]').getAttribute('data-profile-icon'),'users');
  await driverLink.click();
  await page.waitForURL(u=>u.pathname==='/motoboys/details'&&u.searchParams.get('id')==='fixture-driver');
  await page.getByRole('button',{name:'Voltar para motoboys'}).click();
  await page.waitForURL(u=>u.pathname===orderUrl.pathname&&u.search===orderUrl.search);
  await page.getByRole('button',{name:/Responsável pela montagem Comprador Laboratório/}).click();
  await page.waitForURL(u=>u.pathname==='/equipe'&&u.searchParams.get('id')==='fixture-buyer');
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname===orderUrl.pathname&&u.search===orderUrl.search);
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await routeHeader.waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-dfl-op-route="true"]')?.getAttribute('data-dfl-op-route-expanded')==='true');
  assert.equal(await routeHeader.getAttribute('aria-expanded'),'true','route expanded state retained after navigation');
  // Exercise the actual nested return chain through the contextual tools panel.
  const returnTools=route.getByRole('button',{name:'Ferramentas da rota'});
  if(await returnTools.getAttribute('aria-expanded')!=='true')await returnTools.click();
  await route.getByRole('region',{name:'Ferramentas e compartilhamento'}).getByRole('button',{name:'Ver detalhes da rota',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/rotas/details'&&u.searchParams.get('id')==='fixture-route'&&u.searchParams.get('returnTo')==='/');
  // GOLD 193: resumo financeiro da rota na tela real.
  const routeMoney=page.locator('[data-route-money]');
  await routeMoney.locator('[data-money-to-receive]').waitFor();
  assert(await routeMoney.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'gold193 panel without horizontal overflow');
  await routeMoney.screenshot({path:path.join(artifacts,'gold193-route-money-'+width+'.png')});
  const routeUrl=new URL(page.url());
  await page.getByRole('button',{name:'Editar rota',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/rotas/editar');
  await page.getByRole('button',{name:'Voltar à rota',exact:true}).click();
  await page.waitForURL(u=>u.pathname===routeUrl.pathname&&u.search===routeUrl.search);
  await page.getByRole('link',{name:/Abrir detalhes de Cliente Laboratório/}).click();
  await page.waitForURL(u=>u.pathname==='/entregas/details'&&u.searchParams.get('id')==='fixture-stop');
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname===routeUrl.pathname&&u.search===routeUrl.search);
  await page.getByRole('button',{name:'Voltar às rotas',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  const history=page.getByRole('region',{name:'Histórico de rotas finalizadas'});
  const verMais=history.getByRole('button',{name:/Ver mais 1 rota/});
  const closed=history.getByRole('button',{name:/Consultar histórico da Histórico Laboratório 2/});
  // Corrida de hidratação: um clique feito antes de o React anexar o handler se perde. Repete o clique até a rota aparecer.
  for(let attempt=1;attempt<=5;attempt++){
    if(await closed.count())break;
    await verMais.click();
    await closed.waitFor({timeout:4000}).catch(()=>{});
  }
  await closed.click();
  await history.getByRole('button',{name:'Recolher detalhes da Histórico Laboratório 2'}).waitFor();
  await history.getByRole('button',{name:'Ver detalhes da rota',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/rotas/details'&&u.searchParams.get('id')==='fixture-closed-2');
  await page.getByRole('button',{name:'Voltar às rotas',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await history.getByRole('button',{name:'Recolher detalhes da Histórico Laboratório 2'}).waitFor();
  await history.getByRole('button',{name:'Recolher',exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'closed-history-'+width+'.png'),fullPage:true});
  await page.goto(base+'/estoque',{waitUntil:'domcontentloaded',timeout:120000});
  const operations=page.getByRole('button',{name:/Planejamento e conferência/});
  await operations.waitFor();
  assert.equal(await operations.getAttribute('aria-expanded'),'false');
  assert.equal(await page.getByText('Radar de reposição',{exact:true}).count(),0,'no redundant panels by default');
  await page.screenshot({path:path.join(artifacts,'stock-overview-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Abrir busca do Ligeiro',exact:true}).click();
  const globalSearch=page.getByRole('dialog',{name:/Ligeiro: busca global/});
  await globalSearch.waitFor();
  await globalSearch.getByRole('searchbox').fill('fixture-stop');
  await globalSearch.getByText(/Pedido fixture-stop/).waitFor();
  await globalSearch.getByRole('region',{name:'Resultados diretos'}).getByText(/Pedido fixture-stop/).waitFor();
  await page.screenshot({path:path.join(artifacts,'gold-search-relational-'+width+'.png')});
  await globalSearch.getByRole('region',{name:'Registros vinculados'}).getByText('Cliente Laboratório',{exact:true}).waitFor();
  await globalSearch.getByRole('region',{name:'Registros vinculados'}).getByRole('button',{name:/Cliente Laboratório/}).click();
  await page.waitForURL(u=>u.pathname==='/clientes/details'&&u.searchParams.get('id')==='fixture-customer');
  await page.getByRole('button',{name:/Voltar/}).first().click();
  await page.waitForURL(u=>u.pathname==='/estoque');
  await globalSearch.waitFor();
  assert.equal(await globalSearch.getByRole('searchbox').inputValue(),'fixture-stop','return restores the same ephemeral query');
  await page.keyboard.press('Escape');
  await globalSearch.waitFor({state:'hidden'});
  await operations.click();
  await page.getByText('Radar de reposição',{exact:true}).waitFor();
  await page.getByText('Reposição inteligente',{exact:true}).waitFor();
  await page.getByText('Planejamento de compra',{exact:true}).waitFor();
  await operations.click();
  assert.equal(await page.getByText('Radar de reposição',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Filtrar estoque'}).click();
  const filters=page.getByRole('region',{name:'Filtros do estoque'});
  await filters.waitFor();
  await filters.getByRole('button',{name:/Zerado/}).click();
  await filters.getByRole('status').getByText('1 produto',{exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'gold-filter-preview-'+width+'.png')});
  await page.keyboard.press('Escape');
  await filters.waitFor({state:'hidden'});
  assert.equal(await page.getByText(/Filtro ativo: Zerado · 1 produto/).count(),0,'cancel does not commit the stock draft');
  await page.getByRole('button',{name:'Filtrar estoque'}).click();
  await filters.getByRole('button',{name:/Zerado/}).click();
  await filters.getByRole('button',{name:'Aplicar filtros',exact:true}).click();
  await page.getByText(/Filtro ativo: Zerado · 1 produto/).waitFor();
  assert.equal(await page.getByText('Radar de reposição',{exact:true}).count(),0);
  await page.getByRole('region',{name:'Produtos do estoque'}).getByRole('button',{name:'Limpar filtros',exact:true}).click();
  await page.getByRole('button',{name:/Zerados/}).click();
  await page.getByText(/Filtro ativo: Zerado · 1 produto/).waitFor();
  const products=page.getByRole('region',{name:'Produtos do estoque'});
  await products.getByText('Refrigerante Fixture Zero',{exact:true}).waitFor();
  assert.equal(await products.getByText('Refrigerante Fixture Normal',{exact:true}).count(),0);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow in stock');
  await page.screenshot({path:path.join(artifacts,'stock-'+width+'.png'),fullPage:true});
  await page.getByRole('region',{name:'Resumo do estoque'}).getByRole('button',{name:/Ativos/}).click();
  await products.getByText('2 produtos encontrados',{exact:true}).waitFor();
  assert.equal(await page.getByText(/Filtro ativo: Zerado/).count(),0,'Ativos restaura o universo físico');
  const beverageCategory=products.getByRole('button',{name:/Bebidas/});
  await beverageCategory.waitFor();
  assert.equal(await beverageCategory.getAttribute('aria-expanded'),'false','resumo sem filtro conserva categorias compactas');
  await beverageCategory.click();
  assert.equal(await beverageCategory.getAttribute('aria-expanded'),'true','categoria expandida explicitamente');
  await products.getByText('Refrigerante Fixture Normal',{exact:true}).waitFor();
  await products.getByText('Refrigerante Fixture Zero',{exact:true}).waitFor();
  await page.goto(base+'/abastecimentos/novo',{waitUntil:'domcontentloaded',timeout:120000});
  try {
    await page.getByRole('heading',{name:'Nova compra'}).waitFor();
    // Receipt preview is independent of the existing purchase; use a separate context for applying.
    await page.getByRole('button',{name:/Importar cupom/}).click();
    const receipt=page.getByRole('dialog',{name:'Importar cupom'});
    await receipt.getByRole('textbox',{name:'Texto do cupom'}).fill('ARROZ 2 UN X 10,00 20,00\nARROZ 1 UN X 10,00 10,00\nTOMATE 0,500 KG X 8,00 4,00\nTOTAL A PAGAR 34,00');
    await receipt.getByText('2 itens para revisar',{exact:true}).waitFor();
    await receipt.getByText(/3 un ×/).waitFor();
    await receipt.getByRole('button',{name:'Revisar produtos',exact:true}).click();
    assert.equal(await receipt.getByRole('textbox',{name:'Texto do cupom'}).count(),0,'structured cards replace the raw text');
    assert(await receipt.getByRole('button',{name:'Adicionar produtos à compra'}).isDisabled(),'explicit receipt review required');
    await page.screenshot({path:path.join(artifacts,'receipt-preview-'+width+'.png')});
    await receipt.getByRole('button',{name:'Fechar importação'}).click();
    await receipt.waitFor({state:'hidden'});
    assert.equal(await page.getByText('Importado do cupom',{exact:true}).count(),0,'cancel did not change purchase items');
    // V41: data, situação, comprador e pagamento ficam em "Dados da compra"; frete em "Custos adicionais".
    await page.locator('[data-purchase-section="data"] > summary').click();
    // GOLD temporal: real selector, exact minutes, cancel and re-open without stale state.
    const temporalTrigger=page.getByRole('button',{name:'Selecionar data e hora da compra'});
    await temporalTrigger.waitFor();
    const previousTemporal=await temporalTrigger.innerText();
    await temporalTrigger.click();
    const temporal=page.getByRole('dialog',{name:'Quando aconteceu a compra?'});
    await temporal.getByRole('textbox',{name:'Hora',exact:true}).fill('07');
    await temporal.getByRole('textbox',{name:'Minuto',exact:true}).fill('37');
    await temporal.getByRole('button',{name:'Fechar',exact:true}).click();
    await temporal.waitFor({state:'hidden'});
    assert.equal(await temporalTrigger.innerText(),previousTemporal,'cancel preserves purchase timestamp');
    await temporalTrigger.click();
    await temporal.getByRole('textbox',{name:'Hora',exact:true}).fill('07');
    await temporal.getByRole('textbox',{name:'Minuto',exact:true}).fill('37');
    await page.screenshot({path:path.join(artifacts,'gold-temporal-purchase-'+width+'.png')});
    await temporal.getByRole('button',{name:'Confirmar data e horário',exact:true}).click();
    await temporal.waitFor({state:'hidden'});
    assert.match(await temporalTrigger.innerText(),/07:37/,'exact minute preserved');
    await temporalTrigger.click();
    assert.equal(await temporal.getByRole('textbox',{name:'Minuto',exact:true}).inputValue(),'37');
    await page.keyboard.press('Escape');
    await temporal.waitFor({state:'hidden'});
    const buyerPicker=page.getByRole('button',{name:/Não informado.*Vínculo com a equipe/});
    await buyerPicker.waitFor();
    await buyerPicker.click();
    await page.getByRole('button',{name:/Comprador Laboratório/}).click();
    await page.getByRole('button',{name:/Comprador Laboratório.*Vínculo com a equipe/}).click();
    await page.getByRole('button',{name:'Sem responsável informado'}).click();
    await buyerPicker.waitFor();
    const supplierPicker=page.locator('button').filter({has:page.locator('[data-supplier-icon]')});
    await supplierPicker.click();
    const supplierDialog=page.getByRole('dialog',{name:'Selecionar fornecedor'});
    await supplierDialog.getByRole('button',{name:/^Padaria \/ panificação/}).click();
    await supplierDialog.getByRole('button',{name:/Padaria Laboratório/}).click();
    await supplierDialog.waitFor({state:'hidden'});
    await supplierPicker.locator('[data-supplier-icon="bread"]').waitFor();
    assert.match(await supplierPicker.innerText(),/Padaria Laboratório/);
    await page.locator('[data-purchase-section="costs"] > summary').click();
    await page.getByRole('button',{name:'Motoboy',exact:true}).click();
    await page.getByRole('button',{name:'Motoboy da Rota 0',exact:true}).waitFor();
    await page.getByText(/A compra cria uma Rota 0 de coleta/).waitFor();
    await page.getByRole('button',{name:'Uber',exact:true}).click();
    await page.getByText(/Uber será lançado em Despesas/).waitFor();
    await page.getByRole('button',{name:'Outro / sem vínculo',exact:true}).click();
    await page.getByText(/Frete sem vínculo/).waitFor();
    const productPicker=page.locator('button').filter({hasText:'Selecionar produto'}).first();
    await productPicker.click();
    const productDialog=page.getByRole('dialog',{name:'Selecionar produto de estoque'});
    await productDialog.getByRole('button',{name:/Refrigerante Fixture Normal/}).click();
    await productDialog.waitFor({state:'hidden'});
    const physical=page.locator('button').filter({hasText:'Refrigerante Fixture Normal'}).filter({hasText:'em estoque físico'});
    await physical.waitFor();
    assert.match(await physical.innerText(),/12\s*un em estoque físico/);
    await page.screenshot({path:path.join(artifacts,'purchase-'+width+'.png'),fullPage:true});
    // GOLD 194: seletor agrupado por categoria, conferido na tela real e fechado sem alterar a compra.
    await physical.click();
    const picker=page.getByRole('dialog',{name:'Selecionar produto de estoque'});
    await picker.locator('[data-stock-category]').first().waitFor();
    assert(await picker.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'gold194 picker without horizontal overflow');
    await page.screenshot({path:path.join(artifacts,'gold194-picker-'+width+'.png')});
    await picker.getByRole('button',{name:'Fechar seleção de produtos',exact:true}).click();
    await picker.waitFor({state:'hidden'});
    await page.getByRole('button',{name:/Importar cupom fiscal/}).click();
    const review=page.getByRole('dialog',{name:'Importar cupom'});
    await review.getByRole('textbox',{name:'Texto do cupom'}).fill('COD 123 ARROZ 2 UN X 10,00 20,00\nCOD 123 ARROZ 1 UN X 11,00 11,00\nTOMATE 0,500 KG X 8,00 4,00\nTOTAL A PAGAR 35,00');
    await review.getByText('2 itens para revisar',{exact:true}).waitFor();
    await review.getByText('2 linhas agrupadas',{exact:true}).waitFor();
    await review.getByText('Detalhar valores originais',{exact:true}).click();
    await review.getByRole('button',{name:'Separar lançamentos'}).click();
    await review.getByText('3 itens para revisar',{exact:true}).waitFor();
    await review.getByRole('button',{name:/Agrupar novamente/}).click();
    await review.getByText('2 itens para revisar',{exact:true}).waitFor();
    await review.getByRole('checkbox').check();
    await review.getByRole('button',{name:'Adicionar produtos à compra'}).click();
    await review.waitFor({state:'hidden'});
    assert.equal(await page.getByText('Importado do cupom',{exact:true}).count(),2);
    // R15 (CP07): produtos recolhidos, um aberto por vez; o operador abre o item para ver os campos.
    await page.getByRole('button',{name:'Editar ARROZ',exact:true}).click();
    assert.equal((await page.getByRole('textbox',{name:'Total líquido de ARROZ'}).inputValue()).replace(/\s/g,''),'R$31,00');
    assert(await page.getByRole('button',{name:/Cupom adicionado/}).isDisabled());
    await page.screenshot({path:path.join(artifacts,'receipt-applied-'+width+'.png'),fullPage:true});
    await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.includes('dfl-stock-supply-draft:new:account:')&&JSON.parse(localStorage.getItem(k)||'{}').value?.items?.filter(x=>x.receiptSource).length===2));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:'Editar ARROZ',exact:true}).click();
    await page.getByRole('textbox',{name:'Total líquido de ARROZ'}).waitFor();
    assert.equal((await page.getByRole('textbox',{name:'Total líquido de ARROZ'}).inputValue()).replace(/\s/g,''),'R$31,00');
    await page.getByRole('button',{name:'Trocar cupom importado'}).click();
    await page.getByRole('button',{name:'Cancelar',exact:true}).click();
    assert.equal(await page.getByText('Importado do cupom',{exact:true}).count(),2);
    await page.getByRole('button',{name:'Trocar cupom importado'}).click();
    await page.getByRole('button',{name:'Remover cupom',exact:true}).click();
    await page.getByRole('button',{name:'Editar Refrigerante Fixture Normal',exact:true}).click();
    await physical.waitFor();
    assert.equal(await page.getByText('Importado do cupom',{exact:true}).count(),0);
    assert(await page.getByRole('button',{name:/Importar cupom fiscal/}).isEnabled());
  } catch(error) {
    await page.screenshot({path:path.join(artifacts,'purchase-failure-'+width+'.png'),fullPage:true});
    console.error('R85_PURCHASE_FAILURE',await page.locator('body').innerText());throw error;
  }
  await page.evaluate(()=>sessionStorage.setItem('r85:fiscal-shopping','1'));
  await page.goto(base+'/abastecimentos/detalhes?id=fiscal-market',{waitUntil:'domcontentloaded',timeout:120000});
  const market=page.getByRole('region',{name:'Conferência no supermercado'});
  await market.getByRole('heading',{name:'Compra em andamento'}).waitFor();
  await market.getByRole('button',{name:'Conferir Refrigerante Normal fiscal',exact:true}).click();
  await market.getByRole('button',{name:'Conferir Refrigerante Zero bonificado',exact:true}).click();
  assert.equal(await market.getByRole('progressbar').getAttribute('aria-valuenow'),'2');
  assert(await market.getByRole('button',{name:'Revisar fechamento',exact:true}).isEnabled(),'known zero fiscal item does not block checkout');
  await page.screenshot({path:path.join(artifacts,'st03-market-'+width+'.png'),fullPage:true});
  await market.getByRole('button',{name:'Revisar fechamento',exact:true}).click();
  const fiscalFinish=page.getByRole('dialog',{name:'Revisar fechamento da compra'});
  await fiscalFinish.getByText('Total da aquisição',{exact:true}).waitFor();
  assert.match(await fiscalFinish.innerText(),/31,00/);
  assert(await fiscalFinish.getByRole('button',{name:'Confirmar recebimento'}).isDisabled());
  await fiscalFinish.getByRole('button',{name:'Voltar ao mercado'}).click();
  await fiscalFinish.waitFor({state:'hidden'});
  await page.goto(base+'/abastecimentos/detalhes?id=fiscal-close',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('button',{name:'Conferir e lançar no estoque'}).click();
  const fiscalClose=page.getByRole('dialog',{name:'Fechamento da compra'});
  await fiscalClose.getByText('Conferência física',{exact:true}).waitFor();
  assert(await fiscalClose.getByRole('button',{name:'Confirmar e integrar estoque'}).isDisabled());
  await fiscalClose.getByRole('checkbox').check();
  assert(await fiscalClose.getByRole('button',{name:'Confirmar e integrar estoque'}).isEnabled());
  await page.screenshot({path:path.join(artifacts,'st04-checkout-'+width+'.png')});
  await fiscalClose.getByRole('button',{name:'Voltar à compra'}).click();
  await fiscalClose.waitFor({state:'hidden'});
  await page.evaluate(()=>sessionStorage.removeItem('r85:fiscal-shopping'));
  await page.goto(base+'/clientes/details?id=fixture-customer',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Cliente Laboratório'}).waitFor();
  await page.locator('[data-profile-icon="package"][data-profile-tone="violet"]').waitFor();
  await page.getByRole('button',{name:'Editar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/clientes/editar');
  const profilePicker=page.locator('details').filter({hasText:'Ícone e cor do perfil'});
  await profilePicker.locator('summary').click();
  await profilePicker.getByRole('button',{name:'Pessoa',exact:true}).click();
  await profilePicker.getByRole('button',{name:'Verde',exact:true}).click();
  await profilePicker.locator('[data-profile-icon="user"][data-profile-tone="emerald"]').waitFor();
  await page.screenshot({path:path.join(artifacts,'customer-profile-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  const clientDraft=page.getByRole('dialog',{name:'Cadastro de cliente não salvo'});await clientDraft.waitFor();
  await clientDraft.getByRole('button',{name:'Continuar editando'}).click();
  await profilePicker.locator('[data-profile-icon="user"][data-profile-tone="emerald"]').waitFor();
  await page.getByRole('button',{name:'Voltar',exact:true}).click();await clientDraft.getByRole('button',{name:'Descartar alterações'}).click();
  await page.waitForURL(u=>u.pathname==='/clientes/details');
  await page.goto(base+'/motoboys/details?id=fixture-driver',{waitUntil:'domcontentloaded',timeout:120000});
  await page.locator('[data-profile-icon="users"][data-profile-tone="amber"]').waitFor();
  await page.getByRole('button',{name:'Editar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/motoboys/editar');
  const driverPicker=page.locator('details').filter({hasText:'Ícone e cor do perfil'});
  await driverPicker.locator('summary').click();
  await driverPicker.getByRole('button',{name:'Moto / bicicleta',exact:true}).click();
  await driverPicker.getByRole('button',{name:'Azul',exact:true}).click();
  await driverPicker.locator('[data-profile-icon="bike"][data-profile-tone="sky"]').waitFor();
  await page.screenshot({path:path.join(artifacts,'driver-profile-'+width+'.png'),fullPage:true});
  await page.goto(base+'/clientes/details?id=fixture-customer',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Cliente Laboratório'}).waitFor();
  const customerUrl=new URL(page.url());
  const timeline=page.locator('details[data-history-key="client-timeline:fixture-stop"]');
  await timeline.waitFor();
  if(await timeline.getAttribute('open')===null)await timeline.locator('summary').click();
  await timeline.getByRole('button',{name:/Abrir rota/}).click();
  await page.waitForURL(u=>u.pathname==='/rotas/details'&&u.searchParams.get('id')==='fixture-route');
  await page.getByRole('button',{name:'Voltar às rotas',exact:true}).click();
  await page.waitForURL(u=>u.pathname===customerUrl.pathname&&u.search===customerUrl.search);
  await timeline.getByRole('button',{name:/Abrir ficha detalhada do pedido/}).waitFor();
  await timeline.getByRole('button',{name:/Abrir ficha detalhada do pedido/}).click();
  await page.waitForURL(u=>u.pathname==='/entregas/details'&&u.searchParams.get('id')==='fixture-stop');
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname===customerUrl.pathname&&u.search===customerUrl.search);
  await timeline.getByRole('button',{name:/Abrir ficha detalhada do pedido/}).waitFor();
  await page.getByRole('button',{name:'Abrir Inteligência deste cliente'}).click();
  await page.waitForURL(u=>u.pathname==='/clientes/inteligencia'&&u.searchParams.get('cliente')==='fixture-customer');
  await page.getByRole('button',{name:'Voltar aos clientes'}).click();
  await page.waitForURL(u=>u.pathname===customerUrl.pathname&&u.search===customerUrl.search);
  await page.getByRole('button',{name:/Ver todos os pedidos de Cliente Laboratório/}).click();
  await page.waitForURL(u=>u.pathname==='/entregas'&&u.searchParams.get('customer')==='fixture-customer'&&u.searchParams.get('allDates')==='1');
  const editScenario=await isolatedFormPage(),editPage=editScenario.fixture;
  try {
    await editPage.addInitScript(()=>sessionStorage.setItem('r85:edit-order-contact','1'));
    await editPage.goto(base+'/entregas/editar?id=fixture-stop',{waitUntil:'domcontentloaded',timeout:120000});
    const editPhone=editPage.getByPlaceholder(/WhatsApp/).first();
    await editPhone.waitFor();
    const editOrigins=editPage.locator('[data-origin-selector]');
    assert.deepEqual(await editOrigins.locator('[data-origin-choice]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-origin-choice')).sort()),['dfl','food99','ifood','keeta'],'edit has four primary origins');
    assert.equal(await editOrigins.locator('[data-origin-choice][aria-pressed="true"]').count(),1,'edit has one selected origin');
    assert.deepEqual(await editOrigins.locator('[data-direct-channel]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-direct-channel')).sort()),['store','whatsapp'],'edit preserves two DFL channels');
    assert.equal(await editOrigins.locator('[data-direct-channel="store"]').getAttribute('aria-pressed'),'true','historic store channel retained');
    for(const badge of await editOrigins.locator('[data-origin-size="selection"]').all()){const rect=await badge.boundingBox();assert.equal(rect.width,48);assert.equal(rect.height,48);}
    const editOpt=editPage.getByRole('checkbox',{name:'Avisar pelo WhatsApp',exact:true});
    await editOpt.waitFor();
    assert.equal((await editPhone.inputValue()).replace(/\D/g,''),'34999990000','edit uses the explicit order recipient');
    assert.equal(await editOpt.count(),1,'edit has only one opt-in');
    assert.equal(await editOpt.isChecked(),false,'editing an opted-out order does not silently activate notices');
    await editOpt.check();
    assert(await editOpt.isChecked(),'one selection authorizes current recipient on save');
    await editPhone.fill('34999990001');
    assert.equal(await editOpt.isChecked(),false,'changing existing phone invalidates old consent');
    await editPage.screenshot({path:path.join(artifacts,'ctx07-edit-'+width+'.png'),fullPage:true});
    await editOpt.check();
    assert(await editOpt.isChecked(),'new recipient can be explicitly authorized once');
    await editPhone.fill('(55) 34999-92756');
    assert.equal(await editOpt.count(),0,'invalid replacement cannot authorize');
  }finally{await editScenario.close();}
  const siteEditScenario=await isolatedFormPage(),siteEditPage=siteEditScenario.fixture;
  try{
    await siteEditPage.addInitScript(()=>sessionStorage.setItem('r85:site-edit-identity','1'));
    await siteEditPage.goto(base+'/entregas/editar?id=fixture-stop',{waitUntil:'domcontentloaded',timeout:120000});
    const selector=siteEditPage.locator('[data-origin-selector]');
    await selector.locator('[data-direct-channel="site"]').waitFor();
    assert.equal(await selector.locator('[data-origin-choice="dfl"]').getAttribute('aria-pressed'),'true','Site visually grouped inside DFL');
    assert.equal(await selector.locator('[data-direct-channel="site"]').getAttribute('aria-pressed'),'true','verified Site channel selected');
    assert.equal(await selector.locator('[data-direct-channel="store"]').getAttribute('aria-pressed'),'false','not reclassified as store');
    assert.equal(await selector.locator('[data-direct-channel="whatsapp"]').getAttribute('aria-pressed'),'false');
    assert(await selector.locator('[data-direct-channel="store"]').isDisabled(),'integrated origin cannot be rewritten manually');
    await siteEditPage.screenshot({path:path.join(artifacts,'site-commercial-identity-'+width+'.png')});
  }finally{await siteEditScenario.close();}
  if(width===360){
    const lab=await isolatedFormPage(),ctx=lab.fixture;
    try{
      await ctx.addInitScript(()=>{sessionStorage.setItem('vii:context','1');sessionStorage.setItem('dfl:r78:visual:route:fixture-route','0');sessionStorage.setItem('dfl:r78:visual:route:vii-built','1');});
      await ctx.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
      const send=step=>ctx.evaluate(detail=>window.dispatchEvent(new CustomEvent('vii:context-event',{detail})),step);
      const header=name=>ctx.locator('[data-dfl-route-header]').filter({hasText:name});
      const expectOpen=async(name,value)=>{await ctx.locator('[data-dfl-route-header][aria-expanded="'+value+'"]').filter({hasText:name}).waitFor();};
      await expectOpen('Rota Laboratório',true);
      await header('Rota Laboratório').click();
      await expectOpen('Rota Laboratório',false);
      await send('technical');await ctx.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.equal(await header('Rota Laboratório').getAttribute('aria-expanded'),'false');
      await send('pair');await expectOpen('Pronta VII',true);
      await send('solo');await expectOpen('Rota Laboratório',true);
      await header('Rota Laboratório').click();await expectOpen('Rota Laboratório',false);
      await header('Rota Laboratório').click();await expectOpen('Rota Laboratório',true);
      await send('all');await expectOpen('Montagem VII',true);await expectOpen('Pronta VII',false);await expectOpen('Rota Laboratório',false);
      await ctx.screenshot({path:path.join(artifacts,'master-r01-context.png'),fullPage:true});
      await ctx.locator('[data-dfl-bottom-nav]').getByRole('button',{name:'Adicionar',exact:true}).click();
      await ctx.getByRole('button',{name:/Adicionar entrega/}).click();
      await ctx.locator('[data-origin-choice="dfl"]').click();
      await ctx.locator('#dfl-delivery-route').getByText('Montagem VII',{exact:false}).first().waitFor();
      console.log('MASTER-R01 context transitions and CTA PASS');
    }finally{await lab.close();}
    for(const variant of ['edit','extra','manual']){
      const form=await isolatedFormPage(),f=form.fixture;
      try{
        await f.addInitScript(()=>sessionStorage.setItem('vii:contact','1'));
        await f.goto(base+(variant==='edit'?'/entregas/editar?id=fixture-stop':'/entregas/nova?route=fixture-route'),{waitUntil:'domcontentloaded',timeout:120000});
        const search=f.locator('[data-customer-search]'),tel=f.getByPlaceholder(/WhatsApp/).first(),note=f.getByPlaceholder(/Portão, cuidado/);
        await search.waitFor();
        if(variant==='extra'){
          await f.getByPlaceholder(/Rua Zeca Mota/).first().fill('Rua Laboratório, 1');
          await f.getByText('Mais pedidos neste endereço?',{exact:true}).locator('xpath=../..').getByRole('button',{name:'Adicionar',exact:true}).click();
          await f.getByText('Remover somente este pedido').waitFor();
        }else if(variant==='manual')await f.locator('[data-origin-choice="dfl"]').click();
        const choose=async id=>{
          await search.fill('Pessoa Teste');
          await f.locator('[data-customer-result="'+id+'"]').click();
          await f.getByRole('button',{name:'Usar nesta entrega',exact:true}).click();
          await f.locator('[data-identified-customer]').waitFor();
        };
        await choose('vii-a');
        assert.equal((await tel.inputValue()).replace(/\D/g,''),'34999991234');
        assert.equal(await note.inputValue(),'Somente A');
        if(variant==='manual'){await tel.fill('34999991235');await f.locator('[data-extras-title]').click();await note.fill('Digitado pelo operador');}
        await f.locator('[data-identified-customer]').getByRole('button',{name:'Alterar'}).click();
        await choose('vii-b');
        assert.equal((await tel.inputValue()).replace(/\D/g,''),variant==='manual'?'34999991235':'');
        assert.equal(await note.inputValue(),variant==='manual'?'Digitado pelo operador':'');
        await f.screenshot({path:path.join(artifacts,'master-r02-'+variant+'.png'),fullPage:true});
        console.log('MASTER-R02 A -> Alterar -> B PASS '+variant);
      }finally{await form.close();}
    }
  }
  const discoveryScenario=await isolatedFormPage(),discovery=discoveryScenario.fixture;
  try{
    await discovery.addInitScript(()=>{sessionStorage.setItem('r85:customer-destinations','1');sessionStorage.setItem('r85:expanded-customer-search','1');});
    await discovery.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
    if(width===360){
      for(const source of ['keeta','food99']){
        await discovery.locator('[data-origin-choice="'+source+'"]').click();
        const pasted=discovery.locator('[data-dfl-parser-input]');
        await pasted.fill('0535\n\n50.00\n\nBeatriz Aparecida da Silva');
        const preview=discovery.locator('[data-marketplace-preview]');
        for(const label of ['0535','R$ 50,00','Beatriz Aparecida da Silva','Pago pela plataforma'])await preview.getByText(label,{exact:true}).waitFor();
        assert.equal(await preview.getByText('Revisar',{exact:true}).count(),0);
        await preview.screenshot({path:path.join(artifacts,'vii-parser-'+source+'-'+width+'.png')});
        await pasted.fill('');
      }
    }
    await discovery.locator('[data-origin-choice="dfl"]').click();
    const input=discovery.getByPlaceholder('Nome, telefone ou pedido');
    await input.fill('Cliente Sem Correspondência VII');
await discovery.getByText(/Novo cliente · Dados verificados ao salvar/).waitFor();
assert.equal(await discovery.getByRole('button',{name:'Continuar como novo cliente'}).count(),0);
await discovery.screenshot({path:path.join(artifacts,'vii-new-'+width+'.png'),fullPage:true});
await input.fill('Cliente Expansão');
    const moreCustomers=discovery.getByRole('button',{name:/Mostrar mais clientes/});await moreCustomers.waitFor();
    assert.equal(await discovery.locator('[data-customer-result^="fixture-expand-"]').count(),6,'compact initial results');
    await moreCustomers.click();
    assert.equal(await discovery.locator('[data-customer-result^="fixture-expand-"]').count(),9,'no matching customer hidden by the initial limit');
    await input.fill('(34) 99999-0001');
    const homonym=discovery.locator('[data-customer-result="fixture-homonym"]');
    await homonym.getByText('Contato correspondente',{exact:true}).waitFor();
    assert.equal(await discovery.locator('[data-customer-result="fixture-customer"]').count(),0,'specific contact does not match a different homonym');
    await input.fill('Rua Laboratório, 2');
    const selected=discovery.locator('[data-customer-result="fixture-customer"]');
    await selected.getByText('Destino correspondente',{exact:true}).waitFor();
    await selected.getByText('Rua Laboratório, 2',{exact:true}).waitFor();
    assert.equal(await homonym.count(),0,'secondary address is not attributed to another customer');
    await input.fill('fixture-stop');
    await selected.getByText('Referência comercial vinculada',{exact:true}).waitFor();
    await input.fill('Cliente Laboratório');
    await discovery.locator('[data-customer-result="fixture-customer"]').waitFor();
    await discovery.locator('[data-customer-result="fixture-homonym"]').waitFor();
    assert.equal(await discovery.locator('[data-customer-result="fixture-merged"]').count(),0,'merged alias absent from selectable results');
    assert(await discovery.locator('[data-customer-result="fixture-customer"] [data-origin-id]').count()>0,'history displays proven commercial channels');
    await discovery.screenshot({path:path.join(artifacts,'op09b-customer-discovery-'+width+'.png'),fullPage:true});
    await discovery.locator('[data-customer-result="fixture-customer"]').click();
    const sheet=discovery.getByRole('dialog',{name:'Contatos e endereços de Cliente Laboratório'});
    await sheet.waitFor();
    const confirm=sheet.getByRole('button',{name:'Usar nesta entrega',exact:true});
    assert(await confirm.isDisabled(),'multiple destinations require explicit selection');
    await sheet.getByRole('button',{name:/Rua Laboratório, 2/}).click();
    await discovery.screenshot({path:path.join(artifacts,'op10b-customer-destination-'+width+'.png')});
    await confirm.click();
    await sheet.waitFor({state:'hidden'});
    assert.equal(await input.count(),0,'selected customer collapses search');
await discovery.locator('[data-identified-customer]').getByRole('button',{name:'Alterar',exact:true}).click();
await input.fill('Residencial Laboratório');
    await discovery.getByRole('button',{name:'Consultar condomínios, torres e unidades'}).click();
    const places=discovery.getByRole('region',{name:'Busca de locais vinculados'});
    await places.getByRole('textbox',{name:'Buscar condomínio ou unidade'}).fill('Torre B');
    await places.getByRole('button',{name:/Residencial Laboratório/}).click();
    await places.getByText('Torre B · Apartamento 202',{exact:true}).waitFor();
    assert.equal(await places.getByText('Torre A · Apartamento 202',{exact:true}).count(),0,'explicit tower filter preserves separate unit');
    await discovery.screenshot({path:path.join(artifacts,'op09b-linked-place-'+width+'.png'),fullPage:true});
    await places.getByRole('button',{name:/Torre B · Apartamento 202/}).click();
    const linkedSheet=discovery.getByRole('dialog',{name:'Contatos e endereços de Cliente Laboratório'});
    await linkedSheet.getByText('Destino selecionado: Torre B · Apartamento 202',{exact:true}).waitFor();
    assert.equal(await linkedSheet.getByRole('button',{name:/Rua Laboratório, 1/}).getAttribute('aria-pressed'),'true','selected unit preserves exact destination into sheet');
    await discovery.screenshot({path:path.join(artifacts,'op10b-linked-unit-confirm-'+width+'.png')});
    await linkedSheet.getByRole('button',{name:'Usar nesta entrega',exact:true}).click();
    await linkedSheet.waitFor({state:'hidden'});
    assert.equal(await discovery.locator('[data-identified-customer] strong').innerText(),'Cliente Laboratório');
assert.equal(await input.count(),0,'linked destination preserves collapsed identification');
await discovery.screenshot({path:path.join(artifacts,'vii-identified-'+width+'.png'),fullPage:true});
    await discovery.getByText('Destino selecionado · Torre B · Apartamento 202',{exact:true}).waitFor();
    assert(await discovery.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'discovery has no horizontal overflow');
  }finally{await discoveryScenario.close();}
  if(width===360){
    const locked=await isolatedFormPage(),f=locked.fixture;
    try{
      await f.addInitScript(()=>sessionStorage.setItem('r85:customer-destinations','1'));
      await f.goto(base+'/entregas/editar?id=fixture-stop',{waitUntil:'domcontentloaded',timeout:120000});
      const query=f.locator('[data-customer-search]');
      await query.focus();await query.fill('Cliente Laboratório');
      const other=f.locator('[data-customer-result="fixture-homonym"]');
      await other.waitFor();assert(await other.isDisabled(),'existing canonical link cannot be replaced by a homonym');
    }finally{await locked.close();}
  }
  const noPhoneScenario=await isolatedFormPage(),noPhonePage=noPhoneScenario.fixture;
  try {
    await noPhonePage.goto(base+'/entregas/editar?id=fixture-stop',{waitUntil:'domcontentloaded',timeout:120000});
    const noPhone=noPhonePage.getByPlaceholder(/WhatsApp/).first();
    await noPhone.waitFor();
    assert.equal(await noPhone.inputValue(),'','linked customer phone is not inherited by an order without recipient');
    assert.equal(await noPhonePage.getByRole('checkbox',{name:'Avisar pelo WhatsApp',exact:true}).count(),0,'no authorization without a valid order recipient');
    await noPhone.fill('34999990002');
    const newOpt=noPhonePage.getByRole('checkbox',{name:'Avisar pelo WhatsApp',exact:true});
    await newOpt.waitFor();
    assert.equal(await newOpt.isChecked(),false,'new recipient does not inherit consent');
    await newOpt.check();
    assert(await newOpt.isChecked(),'new recipient can receive an explicit authorization');
  }finally{await noPhoneScenario.close();}
  await page.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Nova entrega'}).waitFor();
  const origins=page.locator('[data-origin-selector]');
  await origins.waitFor();
  assert.deepEqual(await origins.locator('[data-origin-choice]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-origin-choice')).sort()),['dfl','food99','ifood','keeta'],'four explicit primary origins');
  assert.equal(await origins.locator('[aria-pressed="true"]').count(),1,'only one selected origin');
  assert.equal(await origins.locator('[data-direct-channel]').count(),0,'direct channel hidden for marketplaces');
  await origins.locator('[data-origin-choice="dfl"]').click();
  assert.equal(await origins.locator('[data-origin-choice="dfl"]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await origins.locator('[data-direct-channel]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-direct-channel')).sort()),['store','whatsapp'],'DFL exposes both actual channels');
  await origins.locator('[data-direct-channel="whatsapp"]').click();
  assert.equal(await origins.locator('[data-direct-channel="whatsapp"]').getAttribute('aria-pressed'),'true');
  assert.equal(await origins.locator('[data-direct-channel="store"]').getAttribute('aria-pressed'),'false');
  await page.screenshot({path:path.join(artifacts,'commercial-direct-'+width+'.png')});
  await origins.locator('[data-direct-channel="store"]').click();
  assert.equal(await origins.locator('[data-direct-channel="store"]').getAttribute('aria-pressed'),'true');
  // Keep marketplace-specific fulfillment scenarios on a marketplace order.
  await origins.locator('[data-origin-choice="ifood"]').click();
  assert.equal(await origins.locator('[data-origin-choice="ifood"]').getAttribute('aria-pressed'),'true');
  assert.equal(await origins.locator('[data-direct-channel]').count(),0,'no DFL subchannel in marketplace');
  const sizes=await origins.locator('[data-origin-size="selection"]').evaluateAll(nodes=>nodes.map(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,top:n.getBoundingClientRect().top,font:parseFloat(getComputedStyle(n).fontSize)})));
  assert(sizes.every(s=>s.width===48&&s.height===48&&s.top===sizes[0].top&&s.font>=15),'same row, equal boxes and readable wordmarks');
  assert.equal(await page.getByRole('button',{name:'Abrir perfil'}).count(),0);
  assert.equal(await page.getByText('Novo pedido · conferência inteligente',{exact:true}).count(),0,'redundant banner removed');
  await page.getByRole('button',{name:'Ir para seção',exact:true}).click();
  const sectionMenu=page.getByRole('dialog',{name:'Ir para seção'});
  await sectionMenu.getByRole('button',{name:'Cliente',exact:true}).waitFor();
  assert.equal(await sectionMenu.getByRole('button',{name:'Importação e identificação',exact:true}).count(),0,'only sections present on screen');
  await page.screenshot({path:path.join(artifacts,'section-menu-'+width+'.png')});
  await sectionMenu.getByRole('button',{name:'Fechar',exact:true}).click();
  const beverageRow=page.getByRole('button',{name:'Selecionar bebidas',exact:true});
  const initialBeverageText=await beverageRow.getAttribute('data-beverage-summary');
  await page.getByRole('button',{name:'Selecionar bebidas',exact:true}).click();
  const beverageDialog=page.getByRole('dialog',{name:'Bebidas do pedido'});
  await beverageDialog.getByRole('button',{name:'Aumentar REFRIGERANTE FIXTURE NORMAL',exact:true}).click();
  await beverageDialog.getByRole('button',{name:'Vincular ao estoque · Refrigerante Fixture Normal',exact:true}).click();
  await beverageDialog.getByText('Vínculo escolhido · Refrigerante Fixture Normal',{exact:true}).waitFor();
  await beverageDialog.getByRole('button',{name:'Fechar seletor de bebidas',exact:true}).click();
  assert.equal(await beverageRow.getAttribute('data-beverage-summary'),initialBeverageText,'cancel preserves original beverage text');
  await page.getByRole('button',{name:'Selecionar bebidas',exact:true}).click();
  await beverageDialog.getByRole('button',{name:'Aumentar REFRIGERANTE FIXTURE NORMAL',exact:true}).click();
  await beverageDialog.getByRole('button',{name:'Vincular ao estoque · Refrigerante Fixture Normal',exact:true}).click();
  await beverageDialog.getByRole('button',{name:'Confirmar bebidas',exact:true}).click();
  assert.match(await beverageRow.getAttribute('data-beverage-summary'),/REFRIGERANTE FIXTURE NORMAL/);
  await page.getByRole('button',{name:'Selecionar bebidas',exact:true}).click();
  await beverageDialog.getByText('Vínculo escolhido · Refrigerante Fixture Normal',{exact:true}).waitFor();
  await beverageDialog.getByRole('region',{name:'Prévia do resumo operacional'}).getByText('1 × REFRIGERANTE FIXTURE NORMAL',{exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'order-beverage-link-'+width+'.png')});
  await beverageDialog.getByRole('button',{name:/Adicionar bebida não cadastrada/}).click();
  const manualBeverages=beverageDialog.getByLabel('Descrição completa do pedido',{exact:true});
  await manualBeverages.fill('REFRIGERANTE FIXTURE NORMAL; Bebida artesanal');
  await beverageDialog.getByRole('region',{name:'Prévia do resumo operacional'}).getByText('Bebida artesanal · conferir manualmente',{exact:true}).waitFor();
  await beverageDialog.getByRole('button',{name:'Fechar seletor de bebidas',exact:true}).click();
  const ninetyScenario=await isolatedFormPage(),ninetyPage=ninetyScenario.fixture;
  try {
    await ninetyPage.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
    await ninetyPage.getByRole('button',{name:'99Food',exact:true}).click();
    await ninetyPage.getByRole('button',{name:'Usar sugestão',exact:true}).waitFor();
    assert.equal(await ninetyPage.getByPlaceholder('Ex: 123456').inputValue(),'','suggestion never auto-fills');
    const sequence99=ninetyPage.getByRole('region',{name:'Sugestão de sequência 99Food'});
    const anchor=sequence99.locator('[data-dfl-food99-anchor]');
    await anchor.waitFor();
    assert.equal(await anchor.textContent(),'123456','observed anchor');
    assert.equal(await sequence99.locator('[data-dfl-food99-next]').textContent(),'123457','suggestion matches anchor');
    await sequence99.getByText('Últimos pedidos observados',{exact:true}).click();
    await ninetyPage.screenshot({path:path.join(artifacts,'food99-sequence-'+width+'.png'),fullPage:true});
    await ninetyPage.getByRole('button',{name:'Usar sugestão',exact:true}).click();
    assert.equal(await ninetyPage.getByPlaceholder('Ex: 123456').inputValue(),'123457');
    await ninetyPage.screenshot({path:path.join(artifacts,'food99-suggestion-'+width+'.png'),fullPage:true});
  }finally{await ninetyScenario.close();}
  const input=page.getByPlaceholder(/WhatsApp/).first();
  await input.fill('(55) 34999-92756');
  assert.equal((await input.inputValue()).replace(/\D/g,''),'553499992756','invalid DDD 55 overflow must stay visible');
  assert.equal(await page.locator('[data-dfl-whatsapp-compact="true"]').count(),0,'invalid phone cannot show authorization');
  await input.fill('+1 555 999 0000');
  assert.equal(await input.inputValue(),'+1 555 999 0000','foreign prefix cannot be disguised');
  assert.equal(await page.locator('[data-dfl-whatsapp-compact="true"]').count(),0);
  await input.fill('3434999275');
  assert.equal((await input.inputValue()).replace(/\D/g,''),'3434999275','landline remains 10 digits');
  await input.fill('34999990000');
  const before=(await input.inputValue()).replace(/\D/g,'');
  assert.equal(before,'34999990000','phone must be retained immediately after typing');
  const opt=page.getByRole('checkbox',{name:'Avisar pelo WhatsApp',exact:true});
  await opt.waitFor();
  assert.equal(await opt.count(),1,'single opt-in for a valid phone');
  assert(await opt.isChecked(),'new order defaults to marked consent choice');
  assert.equal(await page.getByRole('button',{name:'Confirmar autorização',exact:true}).count(),0,'no duplicate confirmation');
  await page.getByRole('button',{name:'Salvar e autorizar avisos',exact:true}).waitFor();
  await opt.uncheck();
  await page.getByRole('button',{name:'Salvar entrega',exact:true}).waitFor();
  assert.equal(await opt.isChecked(),false,'operator can turn off all notices');
  await opt.check();
  await page.getByRole('button',{name:'Salvar e autorizar avisos',exact:true}).waitFor();
  const mode=page.getByRole('group',{name:/Modalidade do pedido/});
  assert.equal(await mode.locator('[data-origin-id]').count(),0,'no repeated brand in logistics');
  const modalityIcons=await mode.locator('[data-modality-icon]').evaluateAll(nodes=>nodes.map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height,y:n.getBoundingClientRect().top})));
  assert.equal(modalityIcons.length,3);assert(modalityIcons.every(i=>i.w===22&&i.h===22&&i.y===modalityIcons[0].y),'all logistics icons equal and aligned');
  assert.equal(await mode.locator('[aria-pressed="true"]').count(),1,'only one selected modality');
  await mode.getByRole('button',{name:'Retirada',exact:true}).click();
  await opt.waitFor();assert(await opt.isChecked(),'marketplace pickup has individual consent');
  const pickupSearch=page.getByPlaceholder('Nome, telefone ou pedido');
  await pickupSearch.focus();
  assert.equal(await page.getByRole('button',{name:'Consultar condomínios, torres e unidades'}).count(),0);
  assert.equal(await page.getByText('Endereço de Entrega*',{exact:true}).count(),0);
  assert.equal((await input.inputValue()).replace(/\D/g,''),before,'phone survives pickup transition');
  await mode.getByRole('button',{name:'Entrega da plataforma',exact:true}).click();
  const receiver=page.getByRole('radiogroup',{name:'Quem recebe o pagamento'});
  await receiver.waitFor();
  if(await receiver.getByRole('radio',{checked:true}).count()===0){
    assert.equal(await page.getByRole('heading',{name:'Pagamento',exact:true}).count(),0,'iFood com entregador da plataforma não presume o recebimento');
    await receiver.getByRole('radio',{name:/^A plataforma/}).click();
  }
  await page.getByText('Recebimento pela plataforma',{exact:true}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Pagamento',exact:true}).count(),0,'external marketplace has no direct payment controls');
  assert.equal(await page.getByText('Troco para (R$)',{exact:true}).count(),0,'external marketplace has no DFL change');
  await opt.waitFor();assert.equal(await opt.count(),1,'external delivery has a single kitchen-only consent');
  await mode.getByRole('button',{name:'Entrega DFL',exact:true}).click();
  await opt.waitFor();assert(await opt.isChecked(),'return to own logistics restores draft choice');
  await page.getByRole('button',{name:'Voltar aos pedidos'}).click();
  await page.getByRole('dialog',{name:'Pedido não salvo'}).waitFor();
  await page.getByRole('button',{name:'Continuar editando'}).click();
  await page.getByRole('dialog',{name:'Pedido não salvo'}).waitFor({state:'hidden'});
  assert.equal((await input.inputValue()).replace(/\D/g,''),before,'guard cancellation must preserve the phone');
  await page.screenshot({path:path.join(artifacts,'form-'+width+'.png'),fullPage:true});
  await page.evaluate(()=>window.dispatchEvent(new Event('dfl:app-background')));
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('dfl:delivery-form:v1:')).length),1,'native pause flush preserves one current local draft');
  // Save a real form draft through the guard and verify a fresh page recovers it.
  await page.getByRole('button',{name:'Voltar aos pedidos'}).click();
  await page.getByRole('button',{name:'Salvar rascunho e sair',exact:true}).click();
  await page.waitForURL(u=>u.pathname!=='/entregas/nova');
  await page.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('button',{name:'Recuperar campos',exact:true}).click();
  await input.waitFor();
  assert.equal((await input.inputValue()).replace(/\D/g,''),before,'restored phone is exact');
  assert.equal(await opt.isChecked(),false,'restored draft does not restore a one-use consent');
  await page.screenshot({path:path.join(artifacts,'draft-recovered-'+width+'.png'),fullPage:true});
  await opt.check();
  await page.getByRole('button',{name:'Voltar aos pedidos'}).click();
  await page.getByRole('button',{name:'Descartar alterações'}).click();
  await page.waitForURL(u=>u.pathname!=='/entregas/nova');
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('dfl:delivery-form:v1:')).length),0,'explicit discard removes only the current draft');
  // Cover the other principal R85 destinations at both portrait widths.
  for(const [url,title,file] of [
    ['/loja','Minha Loja','store'],
    ['/mais','Mais','more'],
    ['/mais/preferencias','Preferências','preferences'],
    ['/abastecimentos','Compras','purchases'],
    ['/clientes/inteligencia?cliente=fixture-customer','Inteligência de Clientes','customer-intelligence'],
    ['/motoboys/acerto?id=fixture-driver','Acerto da diária','settlement']
  ]){
    await page.goto(base+url,{waitUntil:'domcontentloaded',timeout:120000});
    await page.getByRole('heading',{name:title,exact:true}).waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow on '+url);
    await page.screenshot({path:path.join(artifacts,file+'-'+width+'.png'),fullPage:true});
    await assertLayoutConformance(page,url);
  }
  // Listas principais: mesma guarda de composição, sem depender de dados específicos.
  for(const url of ['/entregas','/rotas','/motoboys','/relatorios']){
    await page.goto(base+url,{waitUntil:'domcontentloaded',timeout:120000});
    await page.getByRole('heading',{level:1}).first().waitFor();
    await assertLayoutConformance(page,url);
  }
  // Função reorganizada continua alcançável: sem lupa no cabeçalho, a busca da lista leva à Busca 360.
  await page.goto(base+'/entregas',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByPlaceholder('Buscar neste dia').fill('sem resultado algum');
  await page.getByRole('button',{name:'Buscar em todo o app',exact:true}).click();
  await page.getByRole('dialog').first().waitFor();
  await page.goto(base+'/motoboys/acerto?id=fixture-driver',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Acerto da diária',exact:true}).waitFor();
  const preview=page.getByRole('region',{name:'Prévia operacional do acerto'});
  await preview.getByRole('button',{name:'Simular pendentes'}).click();
  await preview.getByText('SIMULAÇÃO · NÃO RECEBIDO · NÃO QUITADO',{exact:true}).waitFor();
  assert.equal(await preview.count(),1,'simulation replaces values in the same operational card');
  assert(await page.getByRole('button',{name:'Desative a simulação para confirmar'}).isDisabled(),'simulated values cannot be settled');
  await page.screenshot({path:path.join(artifacts,'settlement-simulation-'+width+'.png'),fullPage:true});
  await preview.getByRole('button',{name:'Ver realizado'}).click();
  await preview.getByRole('button',{name:'Simular pendentes'}).waitFor();
  assert.equal(await preview.getByText('SIMULAÇÃO · NÃO RECEBIDO · NÃO QUITADO').count(),0,'realized view carries no simulation');
  await page.goto(base+'/mais',{waitUntil:'domcontentloaded',timeout:120000});
  const more=page.getByRole('main').last();
  await page.getByRole('heading',{name:'Mais',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:/Comunicação com clientes/}).count(),1,'one canonical communication entry');
  assert.equal(await page.getByRole('button',{name:/Central de Mensageria/}).count(),0,'no duplicate technical destination');
  await page.getByRole('button',{name:/Comunicação com clientes/}).click();
  await page.getByRole('heading',{name:'Comunicação e avisos'}).waitFor();
  const comm=page.getByRole('navigation',{name:'Áreas de comunicação e avisos'});
  await comm.getByRole('button',{name:'Mensagens',exact:true}).click();
  await page.getByRole('heading',{name:'Central de Mensageria',level:2}).waitFor();
  assert.equal(await page.locator('h1').count(),1,'embedded messaging does not duplicate page title');
  assert.equal(await page.getByRole('button',{name:'Voltar',exact:true}).count(),0,'one hub navigation header');
  await page.screenshot({path:path.join(artifacts,'communication-'+width+'.png'),fullPage:true});
  await comm.getByRole('button',{name:'Acompanhar',exact:true}).click();
  await page.getByRole('heading',{name:'Acompanhamento',level:2}).waitFor();
  assert.equal(await page.locator('h1').count(),1,'embedded tracking does not duplicate page title');
  assert.equal(await page.getByRole('button',{name:'Voltar',exact:true}).count(),0);
  await page.screenshot({path:path.join(artifacts,'tracking-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Voltar para Mais',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/mais');
  await page.getByRole('button',{name:/Inteligência de clientes/}).click();
  // O servidor de desenvolvimento recompila a rota sob demanda (23,6 s medidos no CI).
  await page.getByRole('heading',{name:'Ligeiro',exact:true}).waitFor({timeout:90000});
  // E05: a busca do Ligeiro acha o produto e o termo não segue para a aba vizinha.
  const ligeiroSearch=page.getByRole('textbox',{name:'Buscar no Ligeiro',exact:true});
  await ligeiroSearch.fill('refrigerante fixture');
  await page.getByRole('region',{name:'Encontrado no app'}).getByText(/Refrigerante Fixture Normal/).first().waitFor();
  await page.screenshot({path:path.join(artifacts,'ligeiro-search-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Oportunidades',exact:true}).click();
  assert.equal(await ligeiroSearch.inputValue(),'','search term stays with its tab');
  await page.getByRole('button',{name:'Atenção',exact:true}).click();
  await page.getByRole('button',{name:'Operação',exact:true}).click();
  const radar=page.getByRole('button',{name:/Radar operacional · análises avançadas/});
  await radar.click();
  assert.equal(await radar.getAttribute('aria-expanded'),'true','legacy radar is accessible, not hidden');
  await page.screenshot({path:path.join(artifacts,'intelligence-radar-'+width+'.png'),fullPage:true});
  await page.goto(base+'/estoque/fornecedores',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Fornecedores'}).waitFor();
  await page.getByRole('button',{name:/Padaria Laboratório/}).first().click();
  await page.getByRole('heading',{name:'Fornecedor',exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'supplier-record-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Editar Padaria Laboratório'}).click();
  const supplierEditor=page.getByRole('dialog',{name:'Editar fornecedor'});
  const supplierProfile=supplierEditor.locator('details').filter({hasText:'Ícone e cor do perfil'});
  await supplierProfile.locator('summary').click();
  await supplierProfile.getByRole('button',{name:'Padaria',exact:true}).click();
  await supplierProfile.getByRole('button',{name:'Violeta',exact:true}).click();
  await supplierProfile.locator('[data-profile-icon="wheat"][data-profile-tone="violet"]').waitFor();
  const addressInput=supplierEditor.getByPlaceholder('Ex: Major Gote, 123');
  await addressInput.fill('Rua Laboratório, 1 - Bairro Antigo');
  const mapInput=supplierEditor.getByRole('textbox',{name:'Link do Maps do fornecedor'});
  await mapInput.fill('https://www.google.com/maps?q=-18.123,-46.123');
  await addressInput.fill('Rua Laboratório, 1 - Bairro Novo');
  assert.match(await mapInput.inputValue(),/q=-18.123,-46.123/,'same destination pin survives neighborhood correction');
  await addressInput.fill('Rua Laboratório, 2 - Bairro Novo');
  assert.equal(await mapInput.inputValue(),'','different house number clears previous pin');
  await page.screenshot({path:path.join(artifacts,'supplier-profile-'+width+'.png'),fullPage:true});
  await supplierEditor.getByRole('button',{name:'Fechar formulário'}).click();
  await page.goto(base+'/equipe',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Equipe',exact:true}).waitFor();
  await page.getByRole('button',{name:'Editar Comprador Laboratório'}).click();
  const teamProfile=page.locator('details').filter({hasText:'Ícone e cor do perfil'});
  await teamProfile.locator('summary').click();
  await teamProfile.getByRole('button',{name:'Grupo',exact:true}).click();
  await teamProfile.getByRole('button',{name:'Azul',exact:true}).click();
  await teamProfile.locator('[data-profile-icon="users"][data-profile-tone="sky"]').waitFor();
  await page.screenshot({path:path.join(artifacts,'team-profile-'+width+'.png'),fullPage:true});
  await page.goto(base+'/rotas/nova',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Nova rota',exact:true}).waitFor();
  const assembler=page.getByRole('button',{name:/Não informado.*Vínculo com a equipe/});
  const selectedAssembler=page.getByRole('button',{name:/Comprador Laboratório.*Vínculo com a equipe/});
  await selectedAssembler.waitFor(); // sole active member is selected automatically
  assert.equal(await assembler.count(),0,'single active member selected on open');
  await selectedAssembler.click();
  await page.getByRole('button',{name:'Sem responsável informado'}).click();
  await assembler.waitFor();
  await page.screenshot({path:path.join(artifacts,'route-assembly-'+width+'.png'),fullPage:true});
  await page.goto(base+'/estoque/novo',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('button',{name:'Unidade de controle',exact:true}).click();await page.getByRole('option',{name:'Pacote',exact:true}).click();
  await page.getByRole('textbox',{name:/Quantas unidades avulsas tem cada embalagem/}).fill('100');
  await page.getByRole('button',{name:'Adicionar',exact:true}).click();
  await page.getByRole('textbox',{name:/Nome da apresentação/}).fill('Pacote com 500 unidades');
  const editor=page.locator('section').filter({hasText:'Embalagens de compra'});
  const unitPicker=editor.getByRole('button',{name:'Pacote',exact:true}).last();
  await unitPicker.click();await page.getByRole('option',{name:'Unidade',exact:true}).click();
  await page.getByRole('textbox',{name:'Conteúdo da forma de compra 1'}).fill('500');
  await page.getByRole('textbox',{name:'Conteúdo da forma de compra 1'}).blur();
  await editor.getByText('1 pacote = 5 pacotes',{exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'stock-presentation-content-'+width+'.png'),fullPage:true});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no overflow in stock presentation editor');
  assert.equal(await page.getByRole('button',{name:/^Abrir central de alertas(?:$|:)/}).count(),0,'subpage has no global header');
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
  const alertBell=page.getByRole('button',{name:/^Abrir central de alertas(?:$|:)/});
  const badge=alertBell.locator('[data-dfl-inbox-badge]');await badge.waitFor();
  const expectedAlertCount=Number(await alertBell.getAttribute('data-dfl-alert-count'));
  const unreadBefore=Number(await alertBell.getAttribute('data-dfl-unread-count'));
  // NT09: o número do sino é o que exige ação; atividade não lida aparece só como ponto.
  assert.equal(Number(await badge.getAttribute('data-dfl-inbox-badge')),expectedAlertCount);
  assert(expectedAlertCount>0,'badge counts real projected fronts');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('dfl:notification-inbox-event',{detail:{key:'r85-systemic-notice',title:'Aviso sintético de laboratório',body:'Registro exclusivo do fixture',category:'siteOrder'}})));
  await page.waitForFunction(()=>Number(document.querySelector('button[data-dfl-unread-count]')?.getAttribute('data-dfl-unread-count'))>0);
  assert.equal(await badge.count(),1,'one visual badge');
  assert.equal(Number(await badge.getAttribute('data-dfl-inbox-badge')),expectedAlertCount,'routine activity does not raise the count');
  assert.equal(await badge.textContent(),String(Math.min(99,expectedAlertCount)));
  const bellRect=await alertBell.boundingBox(),badgeRect=await badge.boundingBox(),searchRect=await page.getByRole('button',{name:'Abrir busca do Ligeiro'}).boundingBox();
  assert(badgeRect&&bellRect&&searchRect&&badgeRect.x+badgeRect.width<=searchRect.x+1&&badgeRect.y>=bellRect.y-4,'single badge does not overlap search');
  await alertBell.screenshot({path:path.join(artifacts,'gold-inbox-header-'+width+'.png'),animations:'disabled'});
  await alertBell.click();
  const alerts=page.getByRole('dialog',{name:'Central de alertas operacionais'});await alerts.waitFor();
  await alerts.getByText(/^Precisa da sua atenção · [0-9]+$/).waitFor();
  await alerts.getByRole('button',{name:/Pix aguardando conferência/}).waitFor();
  const recentNotices=alerts.getByRole('region',{name:'Histórico de avisos'});
  await recentNotices.getByText('Aviso sintético de laboratório',{exact:true}).waitFor();
  await recentNotices.getByRole('button',{name:'Ler todas'}).click();
  await recentNotices.getByText('Aviso sintético de laboratório',{exact:true}).waitFor();
  assert.equal(Number(await alertBell.getAttribute('data-dfl-alert-count')),expectedAlertCount,'reading notices does not resolve actions');
  assert.equal(Number(await alertBell.getAttribute('data-dfl-unread-count')),0);
  assert.equal(Number(await badge.getAttribute('data-dfl-inbox-badge')),expectedAlertCount,'reading notices keeps the action count');
  assert.equal(await badge.count(),1);
  const stockAlert=alerts.getByRole('region',{name:'Conferência de estoque'});
  await stockAlert.waitFor();
  await stockAlert.getByRole('button',{name:'Adiar 1h'}).click();
  assert.equal(await stockAlert.count(),0,'defer stock reminder, not physical stock');
  assert.equal(Number(await alertBell.getAttribute('data-dfl-alert-count')),expectedAlertCount-1,'deferred front leaves active count');
  assert.equal(Number(await badge.getAttribute('data-dfl-inbox-badge')),expectedAlertCount-1);
  await alerts.getByText(/Adiados neste aparelho/).click();
  await alerts.getByRole('button',{name:'Reativar alerta de estoque'}).click();
  await stockAlert.waitFor();
  assert.equal(Number(await badge.getAttribute('data-dfl-inbox-badge')),expectedAlertCount,'restored front returns to count');
  await alerts.getByRole('button',{name:/Pix aguardando conferência/}).waitFor();
  await stockAlert.getByRole('button',{name:'Conferir estoque',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/estoque'&&u.searchParams.get('review')==='1');
  await page.getByText('Conferência de estoque',{exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'st02-review-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Reposição',exact:true}).waitFor();
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('button',{name:/^Abrir central de alertas(?:$|:)/}).click();
  await alerts.waitFor();
  await alerts.getByRole('region',{name:'Histórico de avisos'}).waitFor();
  assert(await alerts.locator('[data-dfl-action-title]').count()>0,'action title projection present');
  assert(await alerts.locator('[data-dfl-action-description]').count()>0,'action description projection present');
  assert(await alerts.locator('[data-dfl-action-title],[data-dfl-action-description]').evaluateAll(rows=>rows.every(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1&&getComputedStyle(el).textOverflow!=='ellipsis'&&!['hidden','clip'].includes(getComputedStyle(el).overflowY))),'complete operational action titles and descriptions at narrow widths');
  await alerts.screenshot({path:path.join(artifacts,'gold-alerts-'+width+'.png'),animations:'disabled'});
  await alerts.getByRole('button',{name:'Fechar central de alertas'}).click();
  await page.goto(base+'/mais',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Mais',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:/^Clientes Cadastros e relacionamento/}).count(),0,'Mais no longer duplicates Loja customer registry');
  await page.getByRole('button',{name:/Inteligência de clientes/}).waitFor();
  await page.goto(base+'/loja',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Minha Loja',exact:true}).waitFor();
  await page.getByRole('button',{name:'Abrir busca do Ligeiro',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Gestão',exact:true}).count(),0,'single grouped Loja workspace, no legacy tabs');
  assert.equal(await page.getByRole('button',{name:'Abrir busca do Ligeiro',exact:true}).count(),1,'one root search trigger');
  await page.getByRole('button',{name:/Pedidos do Site/}).first().waitFor();
  assert.equal(await page.getByRole('button',{name:/Planejar reposição e lista de mercado/}).count(),0,'no duplicate purchasing shortcut');
  await page.getByRole('button',{name:'Coletas',exact:true}).waitFor();
  await page.getByRole('button',{name:'Estoque',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/estoque'&&u.searchParams.get('returnTo')==='/loja');
  await page.getByRole('button',{name:'Comprar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/estoque/compras');
  await page.getByRole('heading',{name:'Montar compra',exact:true}).waitFor();
  assert.equal(await page.getByRole('dialog',{name:'Sair da compra'}).count(),0,'opening purchase must not trigger the leave confirmation');
  await page.getByRole('button',{name:'Todos ativos',exact:true}).click();
  const marketSelect=page.getByRole('button',{name:/^(Selecionar|Remover) Refrigerante Fixture Zero da compra$/});
  await marketSelect.waitFor();if(await marketSelect.getAttribute('aria-pressed')!=='true')await marketSelect.click();
  await page.getByRole('textbox',{name:'Quantidade de compra de Refrigerante Fixture Zero'}).fill('2');
  await page.getByRole('button',{name:'Conferir itens no mercado',exact:true}).click();
  const marketSheet=page.getByRole('dialog',{name:'Modo mercado'});await marketSheet.waitFor();
  const marketItem=marketSheet.getByRole('button',{name:/Refrigerante Fixture Zero/});await marketItem.waitFor();const beforeMarket=await marketItem.getAttribute('aria-pressed');await marketItem.click();assert.notEqual(await marketItem.getAttribute('aria-pressed'),beforeMarket,'market checklist toggles without stock receipt');
  await marketSheet.getByRole('button',{name:'Iniciar compra e informar preços',exact:true}).waitFor();
  await marketSheet.screenshot({path:path.join(artifacts,'gold-market-fullscreen-'+width+'.png')});
  await marketSheet.getByRole('button',{name:'Fechar modo mercado'}).click();await marketSheet.waitFor({state:'hidden'});
  assert.equal(await page.getByRole('dialog',{name:'Sair da compra'}).count(),0,'closing market keeps purchase open');
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  const leavePurchase=page.getByRole('dialog',{name:'Sair da compra'});
  if(await leavePurchase.count())await leavePurchase.getByRole('button',{name:'Sair e salvar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/estoque');
  await page.goto(base+'/loja',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('button',{name:/Preços e cotações/}).waitFor();
  // E12: escolha de rota com nenhuma, uma e várias rotas abertas.
  for(const mode of ['none','one','many']){
    const form=await isolatedFormPage();
    await form.fixture.addInitScript(value=>window.sessionStorage.setItem('r85:routes-fixture',value),mode);
    await form.fixture.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
    await form.fixture.getByRole('button',{name:'Selecionar rota',exact:true}).click();
    const picker=form.fixture.getByRole('dialog',{name:'Vincular à rota'});await picker.waitFor();
    assert.equal(await picker.getByRole('radio').count(),mode==='none'?0:mode==='one'?1:2,'route choices for '+mode);
    if(mode!=='none'){await picker.getByRole('radio').first().click();await picker.getByRole('button',{name:/^Vincular à Rota/}).waitFor();await picker.getByText('Guanabara',{exact:true}).waitFor();}
    assert(await form.fixture.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'route picker without horizontal overflow');
    await form.fixture.screenshot({path:path.join(artifacts,'route-choice-'+mode+'-'+width+'.png')});
    await form.close();
  }
  // CI-R15: cartões compactos, seleção, conferência do lote e volta ao mesmo contexto após o individual.
  {
    const lot=await isolatedFormPage();
    await lot.fixture.addInitScript(()=>{
      window.sessionStorage.setItem('r85:routes-fixture','many');
      if(window.sessionStorage.getItem('r85:inbox-lot'))return;window.sessionStorage.setItem('r85:inbox-lot','1');
      const day=new Date().toLocaleDateString('sv-SE'),at=new Date().toISOString();
      const drafts=['keeta','keeta','food99','loja'].map((source,index)=>({id:'inbox-lab-'+index,dayKey:day,createdAt:at,updatedAt:at,source,sourceEvidence:true,status:'ready',rawText:'Pedido de laboratório '+index,confidence:100,missingFields:[],
        parsed:{customerName:'Cliente Lote '+(index+1),address:'Rua Laboratório, '+(index+10)+' - Guanabara',orderId:source==='food99'?'991234':'80'+(index+10),ifoodId:'',phone:'',mapsLink:'',value:'4'+index+',00',customerCharge:'4'+index+',00',subsidy:'',deliveryFee:'',paymentMethod:'pix',isPaid:false,changeFor:'',confirmationCode:'',drinks:[],observations:[]}}));
      for(const prefix of ['dfl-delivery-inbox-v1:','dfl-epoch1:dfl-delivery-inbox-v1:'])window.localStorage.setItem(prefix+day,JSON.stringify({version:1,dayKey:day,drafts}));
    });
    const box=lot.fixture;
    await box.goto(base+'/loja/caixa-de-entrada?q=',{waitUntil:'domcontentloaded',timeout:120000});
    // E11: sem pedido do Site esperando, a Caixa abre sozinha em Importar, sem toque.
    await box.locator('[data-inbox-card]').first().waitFor();
    assert.equal(await box.getByRole('button',{name:/^Importar(,|$)/}).getAttribute('aria-pressed'),'true','opens on Importar');
    assert.equal(await box.locator('[data-inbox-card]').count(),4,'four drafts listed');
    // Escolha manual permanece: ir ao Site não é desfeito pela abertura automática.
    await box.getByRole('button',{name:/^Site(,|$)/}).click();await box.waitForTimeout(3000);
    assert.equal(await box.getByRole('button',{name:/^Site(,|$)/}).getAttribute('aria-pressed'),'true','manual choice kept');
    await box.getByRole('button',{name:/^Importar(,|$)/}).click();await box.locator('[data-inbox-card]').first().waitFor();
    const height=await box.locator('[data-inbox-card]').first().evaluate(node=>node.getBoundingClientRect().height);
    assert(height<=170,'compact inbox card, got '+height);
    await box.getByRole('button',{name:'Filtros',exact:true}).click();
    const manualFilters=box.getByRole('dialog',{name:'Filtrar rascunhos da Caixa de Entrada'});await manualFilters.waitFor();await manualFilters.getByRole('button',{name:/Prontos/}).click();await manualFilters.getByRole('button',{name:'Aplicar',exact:true}).click();await manualFilters.waitFor({state:'hidden'});
    assert(await box.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'inbox fits viewport after filter migration');
    await box.screenshot({path:path.join(artifacts,'gold-inbox-filters-'+width+'.png'),fullPage:true});
    await box.getByRole('button',{name:'Filtros',exact:true}).click();await manualFilters.getByRole('button',{name:'Limpar',exact:true}).click();await manualFilters.getByRole('button',{name:'Aplicar',exact:true}).click();await manualFilters.waitFor({state:'hidden'});
    await box.getByRole('checkbox',{name:'Selecionar Cliente Lote 4'}).click();
    await box.getByRole('button',{name:'Lançar selecionados (3)'}).waitFor();
    await box.screenshot({path:path.join(artifacts,'inbox-lot-'+width+'.png'),fullPage:true});
    await box.screenshot({path:path.join(artifacts,'inbox-lot-view-'+width+'.png')});
    await box.getByRole('button',{name:'Lançar selecionados (3)'}).click();
    const sheet=box.getByRole('dialog',{name:'Lançar 3 entregas'});await sheet.waitFor();
    assert(await box.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'batch sheet without horizontal overflow');
    await box.screenshot({path:path.join(artifacts,'inbox-batch-sheet-'+width+'.png')});
    await sheet.getByRole('button',{name:'Voltar à seleção'}).click();await sheet.waitFor({state:'hidden'});
    await box.locator('[data-inbox-card]').first().getByRole('button',{name:'Editar dados'}).click();
    await box.locator('[data-inbox-card]').first().getByRole('button',{name:'Abrir cadastro completo'}).click();
    await box.waitForURL(u=>u.pathname==='/entregas/nova',{timeout:120000});
    await box.goBack({waitUntil:'domcontentloaded',timeout:120000});
    await box.getByRole('button',{name:'Lançar selecionados (3)'}).waitFor({timeout:120000});
    assert.equal(await box.getByRole('button',{name:/^Importar(,|$)/}).getAttribute('aria-pressed'),'true','returns to the same tab');
    assert.equal(await box.getByRole('checkbox',{name:'Selecionar Cliente Lote 4'}).getAttribute('aria-checked'),'false','selection preserved');
    await lot.close();
  }
  // CI-R15-08: 99Food preenchido à mão; importar só o endereço completa sem falsa pendência nem troca.
  {
    const form=await isolatedFormPage(),f=form.fixture;
    try{
      await f.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
      await f.locator('[data-customer-search]').waitFor();
      await f.locator('[data-origin-choice="food99"]').click();
      await f.locator('[data-modality-choice="delivery"]').click();
      await f.locator('[data-customer-search]').fill('João Laboratório');
      await f.getByPlaceholder('Ex: 123456').fill('829100');
      const text=f.locator('[data-dfl-parser-input]');
      await text.fill('Rua das Flores, 125 - Centro');
      const outcome=f.locator('[data-import-outcome]');await outcome.waitFor();
      assert.equal(await outcome.locator('[data-import-conflict]').count(),0,'address only import has no conflict');
      assert(!/Falta:[^.]*(cliente|pedido|endereço)/.test(await outcome.textContent()),'no false pending for filled fields');
      assert(await f.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'import outcome without horizontal overflow');
      await outcome.scrollIntoViewIfNeeded();
      await f.screenshot({path:path.join(artifacts,'import-context-preview-'+width+'.png')});
      await f.getByRole('button',{name:'Aplicar endereço',exact:true}).click();
      assert.equal(await f.getByPlaceholder('Ex: 123456').inputValue(),'829100','typed order number preserved');
      assert.equal(await f.locator('[data-customer-search]').inputValue(),'João Laboratório','typed customer preserved');
      assert.match(await f.getByPlaceholder(/Rua Zeca Mota/).first().inputValue(),/Rua das Flores/,'address applied');
      await f.screenshot({path:path.join(artifacts,'import-context-applied-'+width+'.png'),fullPage:true});
    }finally{await form.close();}
  }
  const inboxPage=await ctx.newPage();try{
    await inboxPage.goto(base+'/loja/caixa-de-entrada?aba=site',{waitUntil:'domcontentloaded',timeout:120000});
    await inboxPage.getByRole('button',{name:'Filtros do Site',exact:true}).waitFor();
    await inboxPage.screenshot({path:path.join(artifacts,'inbox-site-'+width+'.png'),fullPage:true});
    await inboxPage.getByRole('button',{name:'Filtros do Site',exact:true}).click();
    const siteFilters=inboxPage.getByRole('dialog',{name:'Filtrar pedidos do Site'});await siteFilters.waitFor();
    await siteFilters.getByRole('button',{name:/Agendados ·/}).click();await siteFilters.getByRole('button',{name:'Aplicar',exact:true}).click();await siteFilters.waitFor({state:'hidden'});
    await inboxPage.getByRole('button',{name:'Filtros do Site',exact:true}).click();await siteFilters.getByRole('button',{name:/Agendados ·/}).waitFor();assert.equal(await siteFilters.getByRole('button',{name:/Agendados ·/}).getAttribute('aria-pressed'),'true');
    await siteFilters.getByRole('button',{name:'Limpar',exact:true}).click();await siteFilters.getByRole('button',{name:'Aplicar',exact:true}).click();
    await inboxPage.getByRole('button',{name:/^Importar(,|$)/}).click();
    // Caixa vazia: busca e filtro não aparecem (o filtro dos rascunhos é verificado no cenário com pedidos).
    assert.equal(await inboxPage.getByRole('button',{name:/^Importar(,|$)/}).getAttribute('aria-pressed'),'true','import tab open');
    assert.equal(await inboxPage.getByRole('button',{name:'Filtros',exact:true}).count(),0,'empty inbox shows no draft filter');
    assert(await inboxPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'empty inbox fits viewport');
    await inboxPage.screenshot({path:path.join(artifacts,'op05-import-'+width+'.png'),fullPage:true});
  }finally{await inboxPage.close();}
  await page.getByRole('button',{name:'Abrir busca do Ligeiro',exact:true}).click();
  await page.getByRole('dialog',{name:/Ligeiro: busca global/}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog',{name:/Ligeiro: busca global/}).waitFor({state:'hidden'});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Loja has no horizontal overflow');
  await page.screenshot({path:path.join(artifacts,'gold-loja-'+width+'.png'),fullPage:true});
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('region',{name:'Prontidão da operação'}).waitFor();
  assert.equal(await page.getByRole('region',{name:'Prontidão da operação'}).getByText('Central de alertas').count(),0,'panel does not repeat the header bell');
  assert.equal(await page.getByText('Ações recomendadas',{exact:true}).count(),0,'today Home does not duplicate central list');
  await page.getByRole('button',{name:/^Abrir central de alertas(?:$|:)/}).click();
  await page.getByRole('dialog',{name:'Central de alertas operacionais'}).waitFor();
  await page.getByRole('button',{name:'Fechar central de alertas'}).click();
  await page.evaluate(()=>sessionStorage.setItem('r85:collection-fixture','1'));
  await page.goto(base+'/motoboys/acerto?id=fixture-collector',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Acerto da diária'}).waitFor();
  await page.getByText('Coletas pendentes · 1',{exact:true}).waitFor();
  assert(await page.getByRole('button',{name:'Confirmar acerto',exact:true}).isDisabled(),'pending collection prevents closing even with a fixed fee');
  await page.getByRole('button',{name:'Padaria Laboratório',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/abastecimentos/detalhes'&&u.searchParams.get('id')==='fixture-collection');
  await page.getByRole('heading',{name:'Destino da coleta'}).waitFor();
  const maps=page.getByRole('link',{name:/Conferir no Maps/});
  assert.match(await maps.getAttribute('href'),/-18\.123/,'navigation uses current supplier location');
  await page.screenshot({path:path.join(artifacts,'collection-destination-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Padaria Laboratório',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/estoque/fornecedores'&&u.searchParams.get('id')==='fixture-bakery');
  await page.getByRole('heading',{name:'Fornecedor',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Editar Padaria Laboratório'}).count(),1,'exact supplier selected by ID');
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/abastecimentos/detalhes'&&u.searchParams.get('id')==='fixture-collection');
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/motoboys/acerto'&&u.searchParams.get('id')==='fixture-collector');
  await page.getByText('Coletas pendentes · 1',{exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'collection-settlement-guard-'+width+'.png'),fullPage:true});
  // Collection-only Home: state tabs, distinct actions and read-only sharing.
  await page.evaluate(()=>{sessionStorage.removeItem('r85:collection-fixture');sessionStorage.setItem('r85:collection-home','1');});
  await page.goto(base+'/abastecimentos/coletas',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Coletas',exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Nova coleta',exact:true}).waitFor();
  await page.getByRole('region',{name:'Coletas recebidas'}).getByText('Coleta concluída teste',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Filtros',exact:true}).click();
  await page.getByRole('dialog',{name:'Filtrar coletas'}).waitFor();
  await page.getByRole('button',{name:'Fechar filtros',exact:true}).click();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'collection list fits viewport');
  await page.screenshot({path:path.join(artifacts,'gold-coletas-'+width+'.png'),fullPage:true});
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
  const collectionRegion=page.getByRole('region',{name:'Rotas de coleta'});
  const collectionHistory=page.getByRole('region',{name:'Coletas recebidas'});
  await collectionRegion.getByText('Ações da coleta',{exact:true}).click();
  await collectionRegion.getByRole('button',{name:'Enviar ao motoboy',exact:true}).waitFor();
  assert.equal(await page.getByText('Sem movimento neste período',{exact:true}).count(),0);
  assert.equal(await collectionRegion.getByText('Coleta concluída teste',{exact:true}).count(),0);
  await collectionHistory.getByText('Coleta concluída teste',{exact:true}).waitFor();
  assert(await collectionHistory.evaluate((e)=>e.getBoundingClientRect().top)>await collectionRegion.evaluate((e)=>e.getBoundingClientRect().top),'history after active collections');
  await collectionHistory.getByText('Ações da coleta',{exact:true}).click();
  assert.equal(await collectionHistory.getByRole('button',{name:'Enviar ao motoboy',exact:true}).count(),0);
  assert.equal(await collectionHistory.getByRole('button',{name:'Conferir recebimento',exact:true}).count(),0);
  assert.equal(await collectionHistory.getByRole('button',{name:'Conferir estoque',exact:true}).count(),0,'fee-only collection must not offer stock action');
  await collectionHistory.getByText('Sem produtos · nenhuma entrada de estoque',{exact:true}).waitFor();
  await collectionHistory.getByRole('button',{name:'Corrigir coleta',exact:true}).waitFor();
  await collectionHistory.getByRole('button',{name:'Copiar registro',exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'collection-received-'+width+'.png'),fullPage:true});
  assert.equal(await collectionRegion.getByRole('button',{name:'Pendentes · 1',exact:true}).count(),0,'no tabs in operational list');
  await collectionRegion.getByRole('button',{name:'Editar coleta',exact:true}).waitFor();
  await page.evaluate(()=>{Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.__r85CollectionShare=data.text;}});});
  await collectionRegion.getByRole('button',{name:'Enviar ao motoboy',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Compartilhar',exact:true}).click();
  await page.waitForFunction(()=>typeof window.__r85CollectionShare==='string');
  const order=await page.evaluate(()=>window.__r85CollectionShare);
  assert.match(order,/ORDEM DE COLETA/);assert.match(order,/Padaria Laboratório/);assert.match(order,/7,00/);assert.match(order,/-18\.123/);
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__r85CollectionCopy=text;}}});});
  await collectionRegion.getByRole('button',{name:'Copiar rota',exact:true}).click();
  await page.getByRole('dialog',{name:'Compartilhar coleta'}).getByRole('button',{name:'Copiar coleta',exact:true}).click();
  await page.waitForFunction(()=>typeof window.__r85CollectionCopy==='string');
  assert.match(await page.evaluate(()=>window.__r85CollectionCopy),/Padaria Laboratório/);
  await page.screenshot({path:path.join(artifacts,'experience-collection-'+width+'.png'),fullPage:true});
  await collectionRegion.getByRole('button',{name:'Abrir coleta Padaria Laboratório',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/abastecimentos/detalhes'&&u.searchParams.get('id')==='home-collection');
  await page.getByRole('heading',{name:'Detalhes da coleta',exact:true}).waitFor();
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await collectionRegion.getByRole('button',{name:'Editar coleta',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/abastecimentos/coleta'&&u.searchParams.get('id')==='home-collection');
  await page.getByRole('heading',{name:'Editar coleta',exact:true}).waitFor();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'collection form without horizontal overflow');
  await page.screenshot({path:path.join(artifacts,'collection-edit-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await collectionRegion.getByRole('button',{name:'Conferir recebimento',exact:true}).click();
  const receiptCollection=page.getByRole('dialog',{name:'Conferir recebimento da coleta'});
  await receiptCollection.waitFor();
  const confirmCollection=receiptCollection.getByRole('button',{name:'Confirmar recebimento da coleta',exact:true});
  assert(await confirmCollection.isDisabled(),'requires physical acknowledgment');
  await receiptCollection.getByRole('checkbox').check();
  assert(await confirmCollection.isEnabled(),'fee-only collection explicitly reviewed; no stock write');
  await page.screenshot({path:path.join(artifacts,'collection-receipt-'+width+'.png')});
  await receiptCollection.getByRole('button',{name:'Voltar à coleta',exact:true}).click();
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await collectionRegion.getByRole('button',{name:'Conferir recebimento',exact:true}).waitFor();
  await page.evaluate(()=>sessionStorage.removeItem('r85:collection-home'));
  const quotaProfile=await ctx.newPage();
  try{
    await quotaProfile.addInitScript(()=>sessionStorage.setItem('r85:quota-profile','1'));
    await quotaProfile.goto(base+'/motoboys/details?id=quota-profile-driver',{waitUntil:'domcontentloaded',timeout:120000});
    const quotaDay=quotaProfile.getByRole('button').filter({hasText:/0 rotas? · 0 entregas? · 1 coleta/});
    await quotaDay.waitFor();
    await quotaProfile.getByRole('heading',{name:'Motoboy Fixo Laboratório',exact:true}).waitFor();
    await quotaProfile.getByText('Dias com registros',{exact:true}).waitFor();
    await quotaProfile.getByText('Coletas recebidas',{exact:true}).first().waitFor();
    await quotaDay.click();
    const quotaSection=quotaProfile.getByRole('region',{name:'Coletas do dia'});
    await quotaSection.getByRole('button',{name:/Fornecedor Fixo Laboratório/}).waitFor();
    await quotaSection.getByText(/1 serviço na diária/).waitFor();
    await quotaProfile.screenshot({path:path.join(artifacts,'gold-quota-profile-'+width+'.png'),fullPage:true});
    await quotaSection.getByRole('button',{name:/Fornecedor Fixo Laboratório/}).click();
    await quotaProfile.waitForURL(u=>u.pathname==='/abastecimentos/detalhes'&&u.searchParams.get('id')==='quota-profile-pickup');
    await quotaProfile.getByText('1 serviço na diária',{exact:true}).waitFor();
    await quotaProfile.getByText('Valor do serviço de coleta',{exact:true}).waitFor();
    await quotaProfile.getByText('Coleta recebida · sem entrada de estoque',{exact:true}).waitFor();
    await quotaProfile.getByRole('button',{name:'Abrir acerto vinculado',exact:true}).waitFor();
    await quotaProfile.screenshot({path:path.join(artifacts,'gold-quota-collection-'+width+'.png'),fullPage:true});
    await quotaProfile.getByRole('button',{name:'Abrir acerto vinculado',exact:true}).click();
    await quotaProfile.waitForURL(u=>u.pathname==='/motoboys/acerto'&&u.searchParams.get('id')==='quota-profile-driver');
    await quotaProfile.getByRole('region',{name:'Coletas no acerto'}).getByText(/1 serviço na diária/).waitFor();
    await quotaProfile.screenshot({path:path.join(artifacts,'gold-quota-settlement-'+width+'.png'),fullPage:true});
    console.log('DFL_QUOTA_CROSS_SURFACE_PASS width='+width);
  }finally{await quotaProfile.close();}
  // P0: reproduce empty route -> first delivery in mounted Home, then use
  // trusted CDP touch gestures (not programmatic window.scrollTo).
  await page.evaluate(()=>{sessionStorage.setItem('r85:p0-first-delivery','1');sessionStorage.removeItem('dfl:r78:scroll:/');sessionStorage.removeItem('dfl:r85:departure-scroll:/');});
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
  const p0Route=page.locator('[data-dfl-op-route="true"]').filter({has:page.getByRole('button',{name:/Rota Laboratório.*detalhes da rota/})});
  const p0Head=p0Route.getByRole('button',{name:/Rota Laboratório.*detalhes da rota/});
  await p0Head.waitFor();
  const firstDeliveryStarted=Date.now();
  await page.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-first-delivery')));
  if(await p0Head.getAttribute('aria-expanded')!=='true')await p0Head.click();
  await p0Route.getByRole('button',{name:'Abrir ficha do pedido',exact:true}).waitFor();
  console.log('GOLD_HOME_FIRST_DELIVERY_MS width='+width+' elapsed='+String(Date.now()-firstDeliveryStarted));
  const cdp=await ctx.newCDPSession(page);
  const swipe=async(x,y1,y2)=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:y1}]});for(let n=1;n<=12;n++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y1+(y2-y1)*n/12}]});await page.waitForTimeout(16);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(350);};
  await page.evaluate(()=>window.scrollTo(0,0));
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.dfl-shell')).overflowY),'visible');
  assert.equal(await page.evaluate(()=>document.documentElement.hasAttribute('data-dfl-pull-home')),false);
  assert(await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight+40),'P0 Home fixture has real scroll range');
  await swipe(width/2,700,270);
  await page.waitForFunction(()=>window.scrollY>40);
  const after=await page.evaluate(()=>window.scrollY);
  await swipe(width/2,280,700);
  await page.waitForFunction(y=>window.scrollY<y-20,after);
  await page.getByRole('button',{name:'Buscar pedidos novos',exact:true}).click();
  await p0Head.click();await p0Head.click();
  assert.equal(await p0Head.getAttribute('aria-expanded'),'true');
  await page.screenshot({path:path.join(artifacts,'p0-home-scroll-'+width+'.png'),fullPage:true});
  await cdp.detach();
  await page.evaluate(()=>sessionStorage.removeItem('r85:p0-first-delivery'));
  // Safe-area regression: inject measured-style nonzero insets, without pretending Chromium is Android hardware.
  const safePage=await ctx.newPage();
  try{
    await safePage.addInitScript(()=>{
      document.addEventListener('DOMContentLoaded',()=>{
        document.documentElement.dataset.dflPlatform='android';
        document.documentElement.style.setProperty('--dfl-native-statusbar-fallback','48px');
        document.documentElement.style.setProperty('--dfl-safe-bottom','28px');
      },{once:true});
    });
    await safePage.goto(base+'/abastecimentos',{waitUntil:'domcontentloaded',timeout:120000});
    await safePage.getByRole('heading',{name:'Compras',exact:true}).waitFor();
    const measure=()=>safePage.evaluate(()=>{
      const main=document.querySelector('.dfl-main');
      const nav=document.querySelector('nav[data-dfl-bottom-nav]');
      const header=document.querySelector('header.safe-top');
      return {main:parseFloat(getComputedStyle(main).paddingBottom),nav:nav?parseFloat(getComputedStyle(nav).paddingBottom):null,top:header?parseFloat(getComputedStyle(header).paddingTop):null,overflow:document.documentElement.scrollWidth-innerWidth};
    });
    const purchases=await measure();
    assert.equal(purchases.nav,null,'subpages hide global navigation');
    assert.equal(purchases.top,null,'subpages hide global header');
    assert.equal(purchases.main,40,'subpage reserves gesture inset plus 12px');
    assert(purchases.overflow<=1);
    await safePage.screenshot({path:path.join(artifacts,'safe-area-purchases-'+width+'.png')});
    await safePage.goto(base+'/motoboys/acerto?id=fixture-driver',{waitUntil:'domcontentloaded',timeout:120000});
    await safePage.getByRole('heading',{name:'Acerto da diária'}).waitFor();
    assert.deepEqual(await measure(),purchases,'same shell spacing on settlement and purchases');
    assert.equal(await safePage.locator('.dfl-main > div').first().evaluate(el=>getComputedStyle(el).paddingBottom),'0px','settlement does not duplicate global footer');
    await safePage.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
    await safePage.getByRole('heading',{name:'Nova entrega'}).waitFor();
    const focused=await measure();
    assert.equal(focused.nav,null,'focused form has no global navigation');
    assert.equal(focused.main,40,'focused form reserves only inset and 12px');
    assert.equal(await safePage.locator('[data-dfl-r78-form="new"]').evaluate(el=>getComputedStyle(el).paddingBottom),'0px','focused form does not duplicate bottom padding');
    await safePage.evaluate(()=>{sessionStorage.setItem('dfl:r78:scroll:/entregas/nova','1800');sessionStorage.setItem('dfl:r85:departure-scroll:/entregas/nova','1800');});
    await safePage.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
    await safePage.getByRole('heading',{name:'Nova entrega'}).waitFor();
    await safePage.waitForFunction(()=>window.scrollY<4&&sessionStorage.getItem('dfl:r78:scroll:/entregas/nova')===null);
    const parserInput=safePage.locator('[data-dfl-parser-input]');
    await parserInput.fill('2255 75400962\nCliente: Maria\nRua Teste, 1\nDinheiro R$ 47,00');
    await parserInput.focus();
    await safePage.setViewportSize({width,height:480});
    await safePage.waitForFunction(()=>document.documentElement.dataset.dflKeyboard==='open');
    await safePage.waitForFunction(()=>{const el=document.querySelector('[data-dfl-parser-input]');const r=el.getBoundingClientRect();return r.top>=-2&&r.bottom<=window.innerHeight+2;});
    await parserInput.blur();
    await safePage.waitForFunction(()=>document.documentElement.dataset.dflKeyboard==='closed');
    // Premium host: cancellation and overlapping request must not consent.
    await safePage.evaluate(()=>{window.__closureConfirm=[];const send=(title)=>window.dispatchEvent(new CustomEvent('dfl:operation-confirmation',{cancelable:true,detail:{title,description:'Confirmação sintética',confirmLabel:'Confirmar teste',resolve:result=>window.__closureConfirm.push([title,result])}}));send('Teste modal');send('Teste sobreposto');});
    const confirmDialog=safePage.getByRole('alertdialog',{name:'Teste modal'});await confirmDialog.waitFor();
    await confirmDialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    assert.deepEqual(await safePage.evaluate(()=>window.__closureConfirm),[['Teste sobreposto',null],['Teste modal',null]]);
    await safePage.evaluate(()=>window.dispatchEvent(new CustomEvent('dfl:operation-confirmation',{cancelable:true,detail:{title:'Teste aceite',description:'Ação de laboratório',confirmLabel:'Confirmar teste',resolve:result=>window.__closureConfirm.push(['Teste aceite',result])}})));
    await safePage.getByRole('alertdialog',{name:'Teste aceite'}).getByRole('button',{name:'Confirmar teste'}).click();
    assert.deepEqual(await safePage.evaluate(()=>window.__closureConfirm.at(-1)),['Teste aceite','confirmed']);
    const submit=safePage.locator('form button[type=submit]').last();
    await submit.scrollIntoViewIfNeeded();
    assert(await submit.isVisible(),'save remains visible on reduced viewport');
    await safePage.screenshot({path:path.join(artifacts,'safe-area-focused-'+width+'.png')});
    console.log('R85_SAFE_AREA_PASS width='+width+' '+JSON.stringify({purchases,focused,keyboardViewport:480}));
  }finally{await safePage.close();}
  // Exact incident: live Home, conditional scopes and clipboard text, never a remote write.
  const cashPage=await ctx.newPage();
  try{
    await cashPage.addInitScript(()=>{
      sessionStorage.setItem('r85:cash-fixture','1');
      window.__dflCopiedCash='';
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__dflCopiedCash=text;}},configurable:true});
    });
    await cashPage.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
    const pulse=cashPage.getByLabel('Previsão de dinheiro das rotas abertas');
    await pulse.getByText(/R\$\s*105,00/).first().waitFor();
    await pulse.getByText(/R\$\s*40,10/).waitFor();
    await pulse.getByRole('button',{name:/Dinheiro nas rotas/}).click();
    await pulse.getByText('Cliente Dinheiro A',{exact:true}).waitFor();
    await pulse.getByText('Cliente Dinheiro B',{exact:true}).waitFor();
    await pulse.getByText(/ID iFood 12189251/).waitFor();
    await pulse.getByText(/Pix previsto: R\$\s*3,10/).waitFor();
    assert(await pulse.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'cash details fit mobile width');
    await cashPage.screenshot({path:path.join(artifacts,'route-cash-'+width+'.png'),fullPage:true});
    const cashRoute=cashPage.locator('[data-dfl-op-route="true"]');
    const cashHeader=cashRoute.getByRole('button',{name:/Rota Laboratório.*detalhes da rota/});
    if(await cashHeader.getAttribute('aria-expanded')!=='true')await cashHeader.click();
    const tools=cashRoute.getByRole('button',{name:/Ferramentas da rota/});
    const send=cashRoute.getByRole('button',{name:/Enviar rota/});
    if(!await send.isVisible())await tools.click();
    if(width===412 || width===320){
      await cashRoute.getByRole('button',{name:/Organizar entregas/}).waitFor();
      await cashRoute.screenshot({path:path.join(artifacts,'master-multi-'+width+'.png')});
    }
    await send.click();
    const scope=cashPage.getByRole('region',{name:'Dinheiro da rota'});
    await scope.getByRole('button',{name:'Copiar dinheiro da rota'}).waitFor();
    assert.equal(await scope.getByRole('button').count(),1,'only one scope before completion');
    const copySheet=cashPage.locator('.dfl-bottom-sheet').filter({has:scope});
    await copySheet.getByText('Rota unificada',{exact:true}).waitFor();
    const preview=copySheet.getByRole('region',{name:'Prévia da mensagem'});
    const readyPreview=async()=>{await preview.locator('p').filter({hasText:/\S/}).filter({hasNotText:/Preparando prévia|Prévia indisponível/}).waitFor();};
    await readyPreview();
    await cashPage.screenshot({path:path.join(artifacts,'op15-sharing-'+width+'.png')});
    await preview.getByRole('button',{name:'Dinheiro',exact:true}).click();
    await readyPreview();
    assert((await preview.locator('p').innerText()).includes('40,10'),'cash preview matches pending scope');
    await cashPage.screenshot({path:path.join(artifacts,'op11-cash-'+width+'.png')});
    await preview.getByRole('button',{name:'Checklist',exact:true}).click();
    await readyPreview();
    await cashPage.screenshot({path:path.join(artifacts,'op11-compact-'+width+'.png')});
    await preview.getByRole('button',{name:'Orientada',exact:true}).click();
    await readyPreview();
    assert.equal(await preview.getByRole('button',{name:'Orientada'}).getAttribute('aria-pressed'),'true');
    assert.equal(await cashPage.evaluate(()=>window.__dflCopiedCash),'','preview does not copy');
    const options=copySheet.getByRole('button',{name:/Checklist de saída/});
    await options.click();
    await copySheet.getByRole('group',{name:'Como enviar o checklist?'}).waitFor();
    await copySheet.evaluate(node=>{node.scrollTop=0});
    await cashPage.screenshot({path:path.join(artifacts,'op11-checklist-'+width+'.png')});
    await options.click();
    await scope.getByRole('button',{name:'Copiar dinheiro da rota'}).click();
    await cashPage.waitForFunction(()=>window.__dflCopiedCash.includes('40,10')&&window.__dflCopiedCash.includes('12189251'));
    await cashPage.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-cash-complete')));
    await send.click();
    await scope.getByRole('button',{name:'Todas as entregas da rota'}).waitFor();
    assert.equal(await scope.getByRole('button').count(),2,'both scopes after completion');
    await scope.getByRole('button',{name:'Todas as entregas da rota'}).click();
    await cashPage.waitForFunction(()=>window.__dflCopiedCash.includes('BAIXADAS · NÃO COBRAR NOVAMENTE'));
    console.log('DFL_ROUTE_CASH_BROWSER_PASS width='+width);
  }finally{await cashPage.close();}
  // Real browser exports: actual PNG downloads, actual canvas drawing, no share or remote writes.
  const exportPage=await ctx.newPage();
  try{
    await exportPage.addInitScript(()=>{
      sessionStorage.setItem('r85:export-fixture','1');
      Object.defineProperty(navigator,'share',{value:undefined,configurable:true});
      window.__r85CanvasText=[];
      window.__r85ReceiptPng=[];
      const encode=HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL=function(...args){const data=encode.apply(this,args);if(this.width===1080||this.width===864)window.__r85ReceiptPng.push({data,width:this.width,height:this.height});return data;};
      Object.defineProperty(CanvasRenderingContext2D.prototype,'roundRect',{value:undefined,configurable:true});
      const original=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.__r85CanvasText.push(String(text));return original.call(this,text,...args);};
    });
    await exportPage.goto(base+'/motoboys/acerto?id=export-driver',{waitUntil:'domcontentloaded',timeout:120000});
    await exportPage.getByRole('heading',{name:'Acerto da diária'}).waitFor();
    // The current UI uses a numeric KPI, not the old narrative phrase.
    // Check the actual realized count and the financial basis before export.
    const counts=exportPage.getByLabel('Pedidos atendidos e paradas remuneradas',{exact:true});
    const orderCard=counts.getByText('Pedidos',{exact:true}).locator('xpath=..');
    await orderCard.getByText('35',{exact:true}).waitFor();
    await counts.getByText(/^Paradas?$/).waitFor();
    console.log('R85_EXPORT_FIXTURE_PASS width='+width+' '+await counts.innerText());
    const pngs=[];
    const capture=download=>{pngs.push(download);};
    exportPage.on('download',capture);
    async function exportMode(label,expected,suffix){
      pngs.length=0;
      await exportPage.evaluate(()=>{window.__r85CanvasText=[];window.__r85ReceiptPng=[];});
      await exportPage.getByRole('button',{name:'Compartilhar acerto',exact:true}).click();
      const sheet=exportPage.getByRole('dialog',{name:'Compartilhar acerto',exact:true});
      await sheet.getByRole('button',{name:new RegExp('^'+label)}).click();
      await sheet.waitFor({state:'hidden'});
      for(let i=0;i<80&&pngs.length<expected;i++)await new Promise(resolve=>setTimeout(resolve,250));
      assert.equal(pngs.length,expected,'number of actually downloaded PNGs for '+suffix);
      const rendered=await exportPage.evaluate(()=>window.__r85ReceiptPng);
      assert.equal(rendered.length,expected,'one encoded bitmap per expected page');
      for(let i=0;i<pngs.length;i++){
        const download=pngs[i];
        const filename=download.suggestedFilename();
        assert(filename.includes(suffix)&&filename.endsWith('.png'),'file is named for export mode');
        const destination=path.join(artifacts,'export-'+width+'-'+filename);
        await download.saveAs(destination);
        const bytes=fs.readFileSync(destination);
        assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a','real PNG header');
        const pageIndex=expected===1?0:Number(/-parte-(\d+)-de-\d+\.png$/.exec(filename)?.[1])-1;
        assert(Number.isInteger(pageIndex)&&pageIndex>=0&&pageIndex<expected,'valid page index');
        if(expected>1)assert(filename.endsWith('-de-'+String(expected).padStart(2,'0')+'.png'),'file declares total pages');
        assert.equal(bytes.readUInt32BE(16),suffix==='resumido'?1080:864,'canvas width');
        const height=bytes.readUInt32BE(20);
        assert(suffix==='resumido'?height>=900&&height<=1500:height>=1200&&height<=2400,'bounded dynamic canvas height');
        assert(bytes.equals(Buffer.from(rendered[pageIndex].data.split(',')[1],'base64')),'download is the actual rendered bitmap without truncation');
        assert(bytes.length>10000,'rendered PNG is not empty');
      }
      return exportPage.evaluate(()=>window.__r85CanvasText);
    }
    const summary=await exportMode('Resumo visual',1,'resumido');
    assert(summary.includes('35')&&summary.includes('R$ 100,00'),'summary draws real totals');
    // Fixture: 35 rows of 52px plus route, adjustment and collection headings; three bounded pages.
    const details=await exportMode('Demonstrativo completo',3,'detalhado');
    for(let i=1;i<=3;i++)assert(details.includes(`Rotas e serviços · parte ${i} de 3`),'each page identifies its position');
    for(let i=1;i<=35;i++){
      const id='EX'+String(i).padStart(6,'0');
      assert(details.some(line=>line.includes(id)),'order '+id+' rendered in detailed pages');
    }
    const orderIds=details.filter(line=>/EX\d{6}/.test(line)).map(line=>line.match(/EX\d{6}/)[0]);
    assert.deepEqual(orderIds,Array.from({length:35},(_,i)=>'EX'+String(35-i).padStart(6,'0')),'canvas follows ascending operational indices independently of completion chronology');
    const stopLabels=details.filter(line=>/^Parada \d+ · Teste /.test(line));
    assert.deepEqual(stopLabels,Array.from({length:35},(_,i)=>'Parada '+(i+1)+' · Teste '+String(35-i).padStart(2,'0')),'stop numbers match the displayed operational sequence');
    assert(details.indexOf('ROTA 0 · COLETAS')>=0&&details.indexOf('ROTA 0 · COLETAS')<details.findIndex(line=>line.startsWith('ROTA EXPORTAÇÃO ·')),'collection appears before delivery route');
    assert(details.some(line=>line==='Padaria Exportação'),'collection supplier drawn');
    assert(details.some(line=>line==='R$ 107,00'),'settlement includes collection fee exactly once');
    assert(!details.some(line=>line.includes('VISITAS')||line.includes('PARADAS')),'equal order and visit counts are not repeated');
    assert(!details.some(line=>line.includes('linhas omitidas')),'no omitted rows');
    await exportPage.screenshot({path:path.join(artifacts,'settlement-export-ui-'+width+'.png'),fullPage:true});
    console.log('R85_EXPORT_PASS width='+width+' summary=1 detailed=3 all_35_orders_rendered=true');
  }finally{await exportPage.close();}
  // Recibo já registrado: a imagem usa somente valores gravados, com cada lançamento nomeado.
  const recordedPage=await ctx.newPage();
  try{
    await recordedPage.addInitScript(()=>{
      sessionStorage.setItem('r85:export-fixture','recorded');
      Object.defineProperty(navigator,'share',{value:undefined,configurable:true});
      window.__r85CanvasText=[];
      const original=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.__r85CanvasText.push(String(text));return original.call(this,text,...args);};
    });
    await recordedPage.goto(base+'/motoboys/acerto?id=export-driver',{waitUntil:'domcontentloaded',timeout:120000});
    await recordedPage.getByRole('heading',{name:'Acerto da diária'}).waitFor();
    for(const [label,suffix] of [['Resumo visual','resumido'],['Demonstrativo completo','detalhado']]){
      await recordedPage.evaluate(()=>{window.__r85CanvasText=[];});
      await recordedPage.getByRole('button',{name:'Compartilhar acerto',exact:true}).click();
      const sheet=recordedPage.getByRole('dialog',{name:'Compartilhar acerto',exact:true});
      const [download]=await Promise.all([recordedPage.waitForEvent('download',{timeout:30000}),sheet.getByRole('button',{name:new RegExp('^'+label)}).click()]);
      assert.equal(download.suggestedFilename().startsWith('acerto-registrado-'),true,'recorded receipt keeps its own file name');
      await download.saveAs(path.join(artifacts,'recorded-'+width+'-'+suffix+'.png'));
      const drawn=await recordedPage.evaluate(()=>window.__r85CanvasText);
      for(const text of ['Valor líquido registrado','R$ 107,00','Pedágio do bairro','Vale combustível','+ R$ 12,00','− R$ 5,00'])assert(drawn.includes(text),'recorded receipt draws '+text);
      assert(!drawn.some(line=>/R\$ 0,00/.test(line)),'recorded receipt omits zero lines');
      await sheet.waitFor({state:'hidden'});
    }
    console.log('R85_RECORDED_EXPORT_PASS width='+width);
  }finally{await recordedPage.close();}
  // Actual masked field and picker share one value and a single focus boundary.
  const temporalPage=await ctx.newPage();
  try{
    await temporalPage.goto(base+'/despesas/novo',{waitUntil:'domcontentloaded',timeout:120000});
    const timeInput=temporalPage.getByRole('textbox',{name:'Quando · hora',exact:true});
    await timeInput.waitFor();
    await timeInput.fill('1431');
    assert.equal(await timeInput.inputValue(),'14:31');
    await temporalPage.getByRole('button',{name:'Escolher horário · Quando',exact:true}).click();
    const dialog=temporalPage.getByRole('dialog',{name:'Quando',exact:true});
    await dialog.getByRole('textbox',{name:'Hora',exact:true}).fill('19');
    await dialog.getByRole('textbox',{name:'Minuto',exact:true}).fill('58');
    await dialog.getByRole('button',{name:'Confirmar horário',exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    assert.equal(await timeInput.inputValue(),'19:58');
    await timeInput.focus();
    assert.equal(await timeInput.evaluate(el=>getComputedStyle(el).outlineStyle),'none','no inner focus rectangle');
    await temporalPage.screenshot({path:path.join(artifacts,'gold-temporal-expense-'+width+'.png')});
    assert(await temporalPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'temporal field has no horizontal overflow');
  }finally{await temporalPage.close();}
  // Visual inventory: all primary management destinations use the same shell.
  for(const [route,title] of [['/clientes','Clientes'],['/motoboys','Equipe de motoboys'],['/equipe','Equipe'],['/estoque','Estoque'],['/estoque/fornecedores','Fornecedores'],['/abastecimentos','Compras'],['/despesas','Despesas'],['/mais/preferencias','Preferências'],['/mais/comunicacao','Comunicação e avisos'],['/mais/notificacoes','Central de atividade'],['/relatorios','Relatórios']]){
    const auditPage=await ctx.newPage();try{await auditPage.goto(base+route,{waitUntil:'domcontentloaded',timeout:120000});await auditPage.getByRole('heading',{name:title,exact:true}).first().waitFor({timeout:30000});assert(await auditPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow: '+route);await auditPage.screenshot({path:path.join(artifacts,'gold-consistency-'+width+'-'+route.replaceAll('/','-')+'.png'),fullPage:true});console.log('GOLD_PAGE_AUDIT '+width+' '+route);}finally{await auditPage.close();}
  }
  // CI01: homonyms and shared address stay linked to different customer IDs.
  const customerPage=await ctx.newPage();
  try{
    await customerPage.addInitScript(()=>sessionStorage.setItem('r85:customer-destinations','1'));
    await customerPage.goto(base+'/clientes',{waitUntil:'domcontentloaded',timeout:120000});
    const clients=customerPage.getByRole('group',{name:'Central de clientes'});
    await clients.waitFor();
    const rankSection=customerPage.getByRole('region',{name:'Inteligência de clientes'});
    await rankSection.waitFor();
    await rankSection.getByRole('button',{name:'Período do ranking',exact:true}).click();
    const rankPeriod=customerPage.getByRole('dialog',{name:'Período do ranking'});
    await rankPeriod.getByRole('button',{name:'Últimos 7 dias',exact:true}).click();
    await rankPeriod.waitFor({state:'hidden'});
    await rankSection.getByRole('button',{name:'Ver ranking completo',exact:true}).click();
    const rankDialog=customerPage.getByRole('dialog',{name:'Ranking de clientes'});
    await rankDialog.getByText(/Últimos 7 dias ·/).waitFor();
    await rankDialog.getByRole('button',{name:'Fechar ranking'}).click();
    await rankDialog.waitFor({state:'hidden'});
    assert(await customerPage.evaluate(()=>{const a=document.querySelector('[aria-label="Inteligência de clientes"]'),b=document.querySelector('[data-customer-id]');return !!a&&!!b&&!!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);}), 'intelligence precedes directory');
    const search=customerPage.getByPlaceholder('Nome, telefone ou endereço');
    await search.fill('Cliente Laboratório');
    await clients.getByRole('button',{name:'Locais',exact:true}).click();
    const destinations=customerPage.getByRole('region',{name:'Destinos cadastrados'});
    await destinations.getByText('3 destinos dos clientes encontrados.',{exact:false}).waitFor();
    assert.equal(await destinations.getByRole('button',{name:/Rua Laboratório, 1/}).count(),2,'shared address is not merged');
    assert.equal(await destinations.getByRole('button',{name:/Rua Laboratório, 3/}).count(),0,'merged alias is not a live destination');
    await customerPage.screenshot({path:path.join(artifacts,'ci01-destinations-'+width+'.png'),fullPage:true});
    await destinations.getByRole('button',{name:/Rua Laboratório, 2/}).click();
    await customerPage.waitForURL(u=>u.pathname==='/clientes/details'&&u.searchParams.get('id')==='fixture-customer'&&u.searchParams.get('addressId')==='addr-secondary');
    await customerPage.locator('[id="customer-destination-addr-secondary"]').waitFor();
    await customerPage.getByRole('button',{name:'Voltar',exact:true}).click();
    await customerPage.waitForURL(u=>u.pathname==='/clientes');
    await customerPage.getByRole('region',{name:'Destinos cadastrados'}).waitFor();
    assert.equal(await customerPage.getByPlaceholder('Nome, telefone ou endereço').inputValue(),'Cliente Laboratório','search restored after destination detail');
    assert(await customerPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'customer destinations have no horizontal overflow');
    await search.fill('Residencial anterior');
    await customerPage.waitForFunction(()=>Object.entries(sessionStorage).some(([key,raw])=>key.startsWith('dfl:r78:clientes:filters:')&&JSON.parse(raw).query==='Residencial anterior'&&JSON.parse(raw).view==='locais'));
    const placeDirectory=customerPage.getByRole('region',{name:'Locais cadastrados'});
    await placeDirectory.getByRole('button',{name:/Residencial Laboratório/}).click();
    await customerPage.waitForURL(u=>u.pathname==='/clientes/local'&&u.searchParams.has('id'),{timeout:120000});
    await customerPage.getByRole('heading',{name:'Detalhes do local',exact:true}).waitFor();
    await customerPage.getByRole('heading',{name:'Residencial Laboratório',exact:true}).waitFor();
    await customerPage.getByText('Torre A · Apartamento 202',{exact:true}).waitFor();
    await customerPage.getByText('Torre B · Apartamento 202',{exact:true}).waitFor();
    assert.equal(await customerPage.getByRole('button',{name:'Cliente Laboratório',exact:true}).count(),2,'shared place retains both homonyms and independent units');
    assert(await customerPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'place detail has no horizontal overflow');
    await customerPage.screenshot({path:path.join(artifacts,'ci03-place-'+width+'.png'),fullPage:true});
    await customerPage.getByRole('button',{name:'Vincular pedido',exact:true}).click();
    const placeOrders=customerPage.getByRole('dialog',{name:'Vincular pedido ao local'});
    await placeOrders.waitFor();
    assert(await placeOrders.getByRole('button',{name:'Confirmar vínculo do pedido selecionado'}).isDisabled());
    await placeOrders.getByRole('button',{name:/Pedido #fixture-stop/}).click();
    await placeOrders.getByRole('button',{name:'Confirmar vínculo do pedido selecionado'}).click();
    await customerPage.getByRole('button',{name:'Abrir pedido',exact:true}).waitFor();
    await customerPage.getByRole('button',{name:'Editar local',exact:true}).click();
    const placeEdit=customerPage.getByRole('dialog',{name:'Editar local'});
    await placeEdit.getByLabel('Nome do local',{exact:true}).fill('Residencial Revisado');
    assert(await placeEdit.getByLabel('Número',{exact:true}).isDisabled(),'rename cannot change physical identity');
    await placeEdit.getByRole('button',{name:'Salvar alterações',exact:true}).click();
    await customerPage.getByRole('heading',{name:'Residencial Revisado',exact:true}).waitFor();
    await customerPage.getByRole('button',{name:'Abrir pedido',exact:true}).waitFor();
    await customerPage.getByRole('button',{name:'Voltar',exact:true}).click();
    await customerPage.waitForURL(u=>u.pathname==='/clientes');
    await customerPage.locator('[data-dfl-customer-context-ready="true"]').waitFor();
    assert.equal(await customerPage.getByPlaceholder('Nome, telefone ou endereço').inputValue(),'Residencial anterior','place navigation preserves customer search');
    await customerPage.getByRole('region',{name:'Locais cadastrados'}).getByRole('button',{name:/Residencial Revisado/}).waitFor();
    assert.equal(await customerPage.getByRole('group',{name:'Central de clientes'}).getByRole('button',{name:'Locais',exact:true}).getAttribute('aria-pressed'),'true','place tab restored with search');
  }finally{await customerPage.close();}
  // Physical B721 finding: low stock belongs to the bell even when Home is empty.
  const emptyHomePage=await ctx.newPage();
  try{
    await emptyHomePage.addInitScript(()=>sessionStorage.setItem('r85:empty-home-fixture','1'));
    await emptyHomePage.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
    // Sem pedidos e com a loja fechada, o dono vê a preparação da abertura (desenho 01).
    const quiet=emptyHomePage.locator('[data-before-opening], [data-dfl-day-state]');
    await quiet.first().waitFor();
    assert.equal(await emptyHomePage.getByText(/Nenhuma rota .*neste dia/).count(),0,'empty day is said once');
    assert.equal(await emptyHomePage.getByText(/produto[s]? abaixo do mínimo/).count(),0,'empty Home does not duplicate stock action');
    const bell=emptyHomePage.getByRole('button',{name:/^Abrir central de alertas(?:$|:)/});
    const emptyBadge=bell.locator('[data-dfl-inbox-badge]');
    await emptyBadge.waitFor();
    const emptyActions=Number(await bell.getAttribute('data-dfl-alert-count'));
    assert(emptyActions>0,'empty Home retains active stock front');
    assert.equal(await emptyBadge.count(),1);
    assert.equal(Number(await emptyBadge.getAttribute('data-dfl-inbox-badge')),emptyActions+Number(await bell.getAttribute('data-dfl-unread-count')));
    await bell.click();
    const central=emptyHomePage.getByRole('dialog',{name:'Central de alertas operacionais'});
    await central.getByRole('region',{name:'Conferência de estoque'}).getByRole('button',{name:'Conferir estoque'}).waitFor();
    await central.getByRole('button',{name:'Fechar central de alertas'}).click();
    await emptyHomePage.screenshot({path:path.join(artifacts,'gold-empty-home-'+width+'.png')});
  }finally{await emptyHomePage.close();}
  // Actual list readiness: no fake empty result while the first local collection is unavailable.
  const loadingPage=await ctx.newPage();
  try{
    await loadingPage.addInitScript(()=>sessionStorage.setItem('r85:loading-fixture','1'));
    await loadingPage.goto(base+'/clientes',{waitUntil:'domcontentloaded',timeout:120000});
    const loading=loadingPage.locator('[data-dfl-list-state="loading"]');await loading.waitFor();
    assert.equal(await loadingPage.getByText('Nenhum cliente encontrado.',{exact:true}).count(),0);
    await loading.screenshot({path:path.join(artifacts,'gold-loading-'+width+'.png'),animations:'disabled'});
    await loadingPage.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-empty-failed')));
    await loadingPage.locator('[data-dfl-list-state="unconfirmed"]').waitFor();
    await loadingPage.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-empty-restored')));
    const restored=loadingPage.locator('[data-customer-id="fixture-customer"]');
    await restored.getByText('Cliente Restaurado',{exact:true}).waitFor();
    assert(await loadingPage.getByRole('heading',{name:'Clientes',exact:true}).evaluate(e=>e.scrollWidth<=e.clientWidth+1),'customer heading stays readable');
    await loadingPage.getByRole('button',{name:'Novo cliente',exact:true}).waitFor();
    assert.equal(await restored.getByText('5 pedidos',{exact:true}).count(),1,'recovered card preserves five linked orders');
    assert.equal(await loadingPage.locator('[data-dfl-list-state]').count(),0);
  }finally{await loadingPage.close();}
  // Retornos à loja: pedido do cliente, taxa opcional e encerramento com reembolso, sem transbordar.
  const returnsPage=await ctx.newPage();
  try{
    await returnsPage.addInitScript(()=>sessionStorage.setItem('r85:returns-fixture','1'));
    await returnsPage.goto(base+'/entregas/retornos',{waitUntil:'domcontentloaded',timeout:120000});
    await returnsPage.getByText('O cliente pediu nova tentativa').waitFor({timeout:60000});
    for(const width of [320,430]){
      await returnsPage.setViewportSize({width,height:780});
      await returnsPage.screenshot({path:path.join(artifacts,`returns-${width}.png`),fullPage:true});
    }
    await returnsPage.setViewportSize({width:320,height:780});
    // D01/D02: três condições; a indefinida não confirma e a taxa pede valor.
    await returnsPage.getByRole('radio',{name:'Definir posteriormente'}).check();
    assert.ok(await returnsPage.getByRole('button',{name:'Confirmar nova tentativa'}).isDisabled(),'undefined terms promise nothing');
    await returnsPage.getByRole('radio',{name:'Cobrar nova taxa de entrega'}).check();
    await returnsPage.getByLabel('Taxa da nova tentativa em reais').fill('5,00');
    assert.ok(await returnsPage.getByRole('button',{name:'Propor taxa ao cliente'}).isEnabled());
    await returnsPage.screenshot({path:path.join(artifacts,'returns-terms-320.png'),fullPage:true});
    await returnsPage.getByRole('radio',{name:'Sem cobrança adicional'}).check();
    await returnsPage.getByRole('button',{name:'Atualizar informações do cliente'}).first().click();
    const update=returnsPage.getByRole('dialog',{name:'Atualizar informações'});
    await update.getByLabel('Referências e observações').fill('Portão azul');
    await returnsPage.screenshot({path:path.join(artifacts,'returns-update-320.png')});
    assert.ok(await update.getByRole('button',{name:'Salvar atualização'}).isEnabled(),'manual update can be saved');
    await update.getByRole('button',{name:'Fechar'}).click();
    await update.waitFor({state:'hidden'});
    for(const summary of await returnsPage.getByText('Encerrar sem entregar').all())await summary.click();
    // Pedido pago: as três saídas do dinheiro precisam caber e trocar o campo.
    await returnsPage.getByLabel('Valor do reembolso em reais').first().waitFor();
    await returnsPage.getByRole('button',{name:'Fica por acordo'}).first().click();
    await returnsPage.getByLabel('Acordo com o cliente').first().waitFor();
    await returnsPage.getByRole('button',{name:'Devolver depois'}).first().click();
    await returnsPage.getByLabel('Valor do reembolso em reais').first().waitFor();
    assert.ok(await returnsPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'returns page does not overflow at 320px');
    await returnsPage.screenshot({path:path.join(artifacts,'returns-close-320.png'),fullPage:true});
    await returnsPage.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
    const retryCard=returnsPage.locator('[data-redelivery-note]').first();
    await retryCard.waitFor({timeout:60000});
    assert.match(await retryCard.innerText(),/2ª tentativa[\s\S]*Portão verde[\s\S]*Sem nova taxa/);
    await retryCard.scrollIntoViewIfNeeded();
    await returnsPage.screenshot({path:path.join(artifacts,'returns-card-320.png')});
    await returnsPage.evaluate(()=>sessionStorage.setItem('r85:retry-fee-fixture','1'));
    for(const width of [320,412]){
      await returnsPage.setViewportSize({width,height:780});
      await returnsPage.goto(base+'/rotas/details?id=fixture-route',{waitUntil:'domcontentloaded',timeout:120000});
      const money=returnsPage.locator('[data-route-money]');
      await money.locator('[data-money-grand-total]').waitFor({timeout:60000});
      assert.match(await money.innerText(),/Taxa de nova entrega[\s\S]*10,00[\s\S]*Total com taxa/);
      assert(await money.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'retry fee lines without horizontal overflow');
      await money.screenshot({path:path.join(artifacts,`r15-retry-money-${width}.png`)});
      await returnsPage.screenshot({path:path.join(artifacts,`r15-retry-route-${width}.png`),fullPage:true});
    }
    console.log('DFL_R15_REDELIVERY_UI_PASS');
  }finally{await returnsPage.close();}
  // Shared dialogs: keyboard focus, native back, nested confirmation and real toast action.
  const modalPage=await ctx.newPage();
  try{
    await modalPage.addInitScript(()=>sessionStorage.setItem('r85:lh-fixture','1'));
    await modalPage.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
    const trigger=modalPage.locator('[data-dfl-bottom-nav]').getByRole('button',{name:'Adicionar',exact:true});
    await trigger.click();
    const add=modalPage.getByRole('dialog',{name:'Adicionar',exact:true});
    await add.waitFor();
    assert.equal(await modalPage.evaluate(()=>document.body.style.overflow),'hidden');
    await modalPage.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Fechar opções');
    await modalPage.evaluate(()=>{window.__nestedResult=[];window.dispatchEvent(new CustomEvent('dfl:operation-confirmation',{cancelable:true,detail:{title:'Confirmação acima',description:'Somente fixture',confirmLabel:'Confirmar teste',resolve:r=>window.__nestedResult.push(r)}}));});
    const upper=modalPage.getByRole('alertdialog',{name:'Confirmação acima'});
    await upper.waitFor();
    await modalPage.keyboard.press('Escape');
    await upper.waitFor({state:'hidden'});
    assert.deepEqual(await modalPage.evaluate(()=>window.__nestedResult),[null]);
    assert(await add.isVisible(),'Escape closes only upper dialog');
    assert.equal(await modalPage.evaluate(()=>document.body.style.overflow),'hidden','lower dialog owns scroll lock');
    await modalPage.evaluate(()=>window.dispatchEvent(new CustomEvent('dfl:native-back-request',{cancelable:true})));
    await add.waitFor({state:'hidden'});
    await modalPage.waitForFunction(()=>document.body.style.overflow!=='hidden'&&document.activeElement?.getAttribute('aria-label')==='Adicionar');
    await modalPage.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-feedback-short')));
    const short=modalPage.locator('[data-sonner-toast]').filter({hasText:'Salvo.'});
    await short.waitFor();
    await modalPage.waitForFunction(()=>Array.from(document.querySelectorAll('[data-sonner-toast]')).some(e=>e.textContent.includes('Salvo.')&&Number(getComputedStyle(e).opacity)>0.95));
    await short.evaluate(async e=>{await Promise.allSettled(e.getAnimations().map(a=>a.finished));});
    const shortGeometry=await short.evaluate(e=>{const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};return {toast:rect(e),close:rect(e.querySelector('[data-close-button]'))};});
    const bounds=shortGeometry.toast,closeBounds=shortGeometry.close;
    assert(bounds.width<Math.min(width-40,260)&&bounds.height>=59&&bounds.height<=70,'short toast hugs its content');
    assert(Math.abs(bounds.x+bounds.width/2-width/2)<3,'short toast centered in viewport');
    assert(Math.abs((closeBounds.y+closeBounds.height/2)-(bounds.y+bounds.height/2))<2,'close centered vertically inside compact toast');
    assert(closeBounds.x>=bounds.x&&closeBounds.x+closeBounds.width<=bounds.x+bounds.width+1&&closeBounds.width>=44&&closeBounds.height>=44,'close contained with accessible target: '+JSON.stringify(shortGeometry));
    await modalPage.screenshot({path:path.join(artifacts,'gold-feedback-short-'+width+'.png')});
    await short.hover();
    await short.waitFor({state:'hidden',timeout:6000});
    await modalPage.evaluate(()=>window.dispatchEvent(new Event('dfl:lab-feedback')));
    const terminal=modalPage.locator('[data-sonner-toast]').filter({hasText:'1 confirmada · 1 sem confirmação'});
    await terminal.waitFor();
    assert.equal(await terminal.getByText('Salvando teste…',{exact:true}).count(),0);
    const detailAction=terminal.getByRole('button',{name:'Detalhes',exact:true});
    await modalPage.waitForFunction(()=>Array.from(document.querySelectorAll('[data-sonner-toast]')).some(e=>e.textContent.includes('1 confirmada · 1 sem confirmação')&&Number(getComputedStyle(e).opacity)>0.95));
    await terminal.evaluate(async e=>{await Promise.allSettled(e.getAnimations().map(a=>a.finished));});
    const detailGeometry=await terminal.evaluate(e=>{const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};return {toast:rect(e),action:rect(e.querySelector('[data-button][data-action]')||e.querySelector('[data-button]')),content:rect(e.querySelector('[data-content]')),close:rect(e.querySelector('[data-close-button]'))};});
    const {toast:terminalBounds,action:actionBounds,content:textBounds,close:terminalClose}=detailGeometry;
    const cy=r=>r.y+r.height/2;
    assert(terminalBounds.width>bounds.width&&terminalBounds.width<=width-24+1&&terminalBounds.height>=59,'long toast expands within safe viewport');
    assert(Math.abs(terminalBounds.x+terminalBounds.width/2-width/2)<3,'terminal toast centered in viewport');
    assert(Math.abs(cy(actionBounds)-cy(terminalBounds))<2&&Math.abs(cy(terminalClose)-cy(terminalBounds))<2,'Details and X share the center line');
    assert(textBounds.x+textBounds.width<=actionBounds.x+1&&actionBounds.x+actionBounds.width<=terminalClose.x+1&&terminalClose.x+terminalClose.width<=terminalBounds.x+terminalBounds.width+1,'inline action does not overlap text or close');
    assert(actionBounds.height>=44&&actionBounds.width>=44,'Details target remains accessible: '+JSON.stringify(detailGeometry));
    await modalPage.screenshot({path:path.join(artifacts,'gold-feedback-action-'+width+'.png')});
    await detailAction.click();
    const details=modalPage.getByRole('dialog',{name:'Detalhes da operação'});
    await details.getByText('Pedido sintético 2',{exact:true}).waitFor();
    await modalPage.screenshot({path:path.join(artifacts,'gold-feedback-detail-'+width+'.png')});
    await details.getByRole('button',{name:'Entendi',exact:true}).click();
    await details.waitFor({state:'hidden'});
    console.log('DFL_ONE_SHEET_FEEDBACK_BROWSER_PASS width='+width);
  }finally{await modalPage.close();}
  // VI: real rendered diagnostic evidence and relation drill-down, synthetic data only.
  const viPage=await ctx.newPage();
  try{
    await viPage.addInitScript(()=>sessionStorage.setItem('r85:vi-relations','1'));
    await viPage.goto(base+'/mais/diagnostico',{waitUntil:'domcontentloaded',timeout:120000});
    await viPage.getByRole('heading',{name:'Diagnóstico local',exact:true}).waitFor();
    const storage=viPage.getByRole('region',{name:'Aparelho e armazenamento'});
    await storage.getByRole('button',{name:'Verificar armazenamento',exact:true}).click();
    await storage.getByText(/Observação em/).waitFor();
    await storage.getByText(/Uso estimado:/).waitFor();
    await storage.getByText(/não representa todo o aparelho/).waitFor();
    // VF65: todos os itens chegam a um estado final na execução completa.
    const full=viPage.getByRole('region',{name:'Verificação completa'});
    await full.getByRole('button',{name:'Verificar tudo',exact:true}).click();
    await full.getByRole('button',{name:'Verificar tudo novamente',exact:true}).waitFor({timeout:90000});
    const states=await full.locator('[data-diagnostic]').evaluateAll(list=>list.map(node=>node.getAttribute('data-diagnostic-state')));
    assert(states.length===15&&states.every(state=>!['waiting','running'].includes(state)),'VF65 every diagnostic ends: '+states.join(','));
    await viPage.screenshot({path:path.join(artifacts,'vf65-diagnostic-'+width+'.png'),fullPage:true});
    const relation=viPage.getByRole('region',{name:'Integridade relacional'});
    await relation.getByRole('button',{name:'Inspecionar vínculos carregados',exact:true}).click();
    const missing=relation.getByRole('button',{name:/Pedido → cliente.*Destino não encontrado na amostra/});
    await missing.waitFor();
    await viPage.screenshot({path:path.join(artifacts,'vi-diagnostic-evidence-'+width+'.png'),fullPage:true});
    await missing.click();
    await viPage.waitForURL(u=>u.pathname==='/entregas/details'&&u.searchParams.get('id')==='fixture-stop'&&u.searchParams.get('returnTo')==='/mais/diagnostico');
    await viPage.getByRole('button',{name:'Voltar',exact:true}).first().click();
    await viPage.waitForURL(u=>u.pathname==='/mais/diagnostico');
    await viPage.getByRole('region',{name:'Integridade relacional'}).getByRole('button',{name:/Pedido → cliente.*Destino não encontrado na amostra/}).waitFor({timeout:120000});
    await viPage.goto(base+'/mais/inteligencia',{waitUntil:'domcontentloaded',timeout:120000});
    await viPage.getByRole('heading',{name:'Ligeiro',exact:true}).waitFor({timeout:120000});
    await viPage.getByRole('button',{name:'Dados',exact:true}).click();
    const intel=viPage.getByRole('region',{name:'Integridade relacional'});
    await intel.getByRole('button',{name:'Inspecionar vínculos carregados',exact:true}).click();
    await intel.getByRole('button',{name:/Pedido → cliente.*Destino não encontrado na amostra/}).waitFor({timeout:120000});
    await viPage.reload({waitUntil:'domcontentloaded',timeout:120000});
    await viPage.getByRole('region',{name:'Integridade relacional'}).getByRole('button',{name:/Pedido → cliente.*Destino não encontrado na amostra/}).waitFor({timeout:120000});
    assert(await viPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'VI evidence no horizontal overflow');
    await viPage.screenshot({path:path.join(artifacts,'vi-intelligence-relations-'+width+'.png'),fullPage:true});
    await viPage.goto(base+'/abastecimentos/detalhes?id=vi-purchase-fixture',{waitUntil:'domcontentloaded',timeout:120000});
    await viPage.getByRole('button',{name:'Abrir produto vinculado',exact:false}).click();
    await viPage.waitForURL(u=>u.pathname==='/estoque/detalhes'&&u.searchParams.get('id')==='fixture-ok');
    await viPage.locator('summary').filter({hasText:'Compras e fornecedores'}).waitFor();
    await viPage.screenshot({path:path.join(artifacts,'vi-stock-record-'+width+'.png'),fullPage:true});
    const recordUrl=viPage.url();
    await viPage.goto(base+'/estoque/editar?id=fixture-ok',{waitUntil:'domcontentloaded',timeout:120000});
    await viPage.getByRole('button',{name:'Salvar produto'}).waitFor();
    assert(await viPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'product edit no horizontal overflow');
    await viPage.screenshot({path:path.join(artifacts,'vi-stock-edit-'+width+'.png'),fullPage:true});
    // E16: conferência física mostra o ajuste antes de gravar.
    await viPage.goto(base+'/estoque/reconciliar?id=fixture-ok',{waitUntil:'domcontentloaded',timeout:120000});
    await viPage.getByLabel(/Quantidade física conferida/).fill('4');
    await viPage.getByText('Ajuste necessário',{exact:true}).waitFor();
    assert(await viPage.getByRole('button',{name:'Confirmar reconciliação'}).isEnabled(),'reconciliação libera confirmação');
    assert(await viPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'reconciliation no horizontal overflow');
    await viPage.screenshot({path:path.join(artifacts,'vi-stock-reconcile-'+width+'.png'),fullPage:true});
    await viPage.goto(recordUrl,{waitUntil:'domcontentloaded',timeout:120000});
    await viPage.locator('summary').filter({hasText:'Compras e fornecedores'}).waitFor();
    await viPage.locator('summary').filter({hasText:'Compras e fornecedores'}).click();
    const history=viPage.getByRole('region',{name:'Compras vinculadas'});
    await history.getByRole('button',{name:/Compras vinculadas/}).click();
    const purchase=history.getByRole('button',{name:/Padaria Laboratório/});
    await purchase.waitFor();
    await viPage.screenshot({path:path.join(artifacts,'vi-stock-purchases-'+width+'.png'),fullPage:true});
    await purchase.click();
    await viPage.waitForURL(u=>u.pathname==='/abastecimentos/detalhes'&&u.searchParams.get('id')==='vi-purchase-fixture');
    await viPage.getByRole('button',{name:'Padaria Laboratório',exact:true}).click();
    await viPage.waitForURL(u=>u.pathname==='/estoque/fornecedores'&&u.searchParams.get('id')==='fixture-bakery');
    const supplierHistory=viPage.getByRole('region',{name:'Histórico de compras'});
    await supplierHistory.getByRole('button',{name:/Histórico de compras/}).click();
    await supplierHistory.getByRole('button',{name:/Padaria Laboratório/}).waitFor();
    assert(await viPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'VI purchase history no horizontal overflow');
    await viPage.screenshot({path:path.join(artifacts,'vi-supplier-purchases-'+width+'.png'),fullPage:true});
    console.log('DFL_VI_RELATIONAL_BROWSER_PASS width='+width);
  }finally{await viPage.close();}
  // LH projection uses synthetic observations only; no authenticated provider or production traffic.
  const healthPage=await ctx.newPage();
  try{
    await healthPage.addInitScript(()=>sessionStorage.setItem('r85:lh-fixture','1'));
    await healthPage.goto(base+'/mais/saude',{waitUntil:'domcontentloaded',timeout:120000});
    await healthPage.getByRole('heading',{name:'Saúde dos serviços',exact:true}).waitFor();
    const dimensions=healthPage.getByRole('region',{name:'Dimensões independentes'});
    assert.equal(await dimensions.getByText('Não verificado',{exact:true}).count(),9);
    await healthPage.screenshot({path:path.join(artifacts,'lh-health-unknown-'+width+'.png'),fullPage:true});
    await healthPage.getByRole('button',{name:'Verificar serviços',exact:true}).click();
    await dimensions.getByText('Atenção',{exact:true}).waitFor();
    assert.equal(await dimensions.getByText('Não verificado',{exact:true}).count(),8);
    await healthPage.getByRole('button',{name:'Verificar serviços',exact:true}).click();
    assert.equal(await healthPage.evaluate(()=>Number(sessionStorage.getItem('lh:health-reads'))),1,'shared TTL prevents duplicate reads');
    await healthPage.screenshot({path:path.join(artifacts,'lh-health-queue-'+width+'.png'),fullPage:true});
    await healthPage.evaluate(()=>sessionStorage.setItem('lh:shared','1'));
    await healthPage.reload({waitUntil:'domcontentloaded',timeout:120000});
    await healthPage.getByRole('button',{name:'Verificar serviços',exact:true}).click();
    await healthPage.getByText('Conectada',{exact:true}).waitFor();
    await healthPage.getByText('Reportada pelo Site',{exact:true}).waitFor();
    const syncDimension=dimensions.locator('details').filter({hasText:'Sincronização · Site'});
    await syncDimension.locator('summary').click();
    await syncDimension.getByText('Fonte: Site · evidência compartilhada',{exact:true}).waitFor();
    await syncDimension.getByText(/não comprova entrega ponta a ponta/).waitFor();
    assert.equal(await healthPage.getByRole('region',{name:'Dimensões independentes'}).getByText('Não verificado',{exact:true}).count(),3);
    await healthPage.locator('summary').filter({hasText:'Histórico compartilhado · Site'}).click();
    await healthPage.getByText('Recuperação registrada',{exact:false}).waitFor();
    await healthPage.screenshot({path:path.join(artifacts,'lh-health-shared-'+width+'.png'),fullPage:true});
    await healthPage.goto(base+'/entregas/details?id=dfl-123456789012-lh',{waitUntil:'domcontentloaded',timeout:120000});
    await healthPage.locator('#order-tab-mensagens').click();
    await healthPage.getByRole('button',{name:/Histórico de comunicação/}).click();
    await healthPage.getByRole('button',{name:'Consultar histórico',exact:true}).click();
    await healthPage.getByText('4 de 4 registros da amostra',{exact:true}).waitFor();
    // R19 E09: sem grade de estados vazios; a tela declara o que a fonte não afere e os filtros abrem sob demanda.
    await healthPage.getByText(/Solicitadas, entregues, lidas e falhas finais não aferidas/).waitFor();
    await healthPage.locator('summary').filter({hasText:'Filtrar por período e situação'}).click();
    await healthPage.getByRole('button',{name:'Sem data',exact:true}).click();
    await healthPage.getByText('0 de 0 registros da amostra',{exact:true}).waitFor();
    await healthPage.getByRole('button',{name:'Todo o histórico',exact:true}).click();
    await healthPage.getByText('4 de 4 registros da amostra',{exact:true}).waitFor();
    await healthPage.getByRole('button',{name:/1 Aceita pelo provedor/}).click();
    await healthPage.getByText('1 de 4 registros da amostra',{exact:true}).waitFor();
    await healthPage.locator('summary').filter({hasText:'Aviso de recebimento'}).click();
    await healthPage.getByText('Leitura',{exact:true}).waitFor();
    await healthPage.screenshot({path:path.join(artifacts,'lh-history-'+width+'.png'),fullPage:true});
    assert(await healthPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'LH no horizontal overflow');
    console.log('DFL_LH_BROWSER_PASS width='+width);
  }finally{await healthPage.close();}
  if(width===412 || width===320){
    const isolated=await isolatedFormPage(), screen=isolated.fixture;
    try {
      await screen.addInitScript(()=>{
        sessionStorage.setItem('r85:customer-destinations','1');
        sessionStorage.setItem('vi:commercial','1');
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}},configurable:true});
      });
      const visit=async url=>screen.goto(base+url,{waitUntil:'domcontentloaded',timeout:120000});
      const capture=async (key,anchor,fullPage=false)=>{
        try{await anchor.first().waitFor({timeout:45000});}
        catch(error){
          // Diagnóstico: deixa a imagem e o texto da tela que não chegou ao estado esperado.
          await screen.screenshot({path:path.join(artifacts,'falha-'+key+'-'+width+'.png'),fullPage:true});
          console.log('R85_CAPTURE_FAIL '+key+' '+screen.url()+' '+JSON.stringify((await screen.locator('body').innerText()).slice(0,600))+' '+JSON.stringify(await screen.evaluate(()=>[...document.querySelectorAll('h1,h2,[role=dialog]')].slice(0,12).map(e=>[e.tagName,e.textContent.slice(0,40),e.getClientRects().length,e.closest('[aria-hidden=true],[inert]')?'oculto':'visivel']))));
          throw error;
        }
        assert(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' viewport');
        await screen.screenshot({path:path.join(artifacts,key+'-'+width+'.png'),fullPage});
      };
      await visit('/entregas/details?id=fixture-pickup');
      const units=screen.getByText('+ 4× Ovo',{exact:true});
      await units.waitFor();
      await screen.getByText('4× Batata',{exact:true}).waitFor();
      assert.equal(await units.count(),1);
      // Total e quantidade por unidade explícitos, uma única vez, junto do próprio produto.
      await screen.getByText('2 por unidade',{exact:true}).waitFor();
      await screen.getByText('Obs.: Sem sal',{exact:true}).waitFor();
      await screen.getByText(/Separar embalagens/).first().waitFor();
      await capture('cx17-pickup',units,true);
      await visit('/clientes/duplicados');
      await screen.getByRole('button',{name:/^Ver todos os casos/}).click();
      await screen.getByRole('button',{name:'Comparar cadastros',exact:true}).first().click();
      await screen.getByText('PRINCIPAL',{exact:true}).first().waitFor();
      await capture('ci02-review',screen.getByRole('heading',{name:'Revisar clientes'}),true);
      // A03: a jornada inteira da unificação, com o servidor respondendo cada estado.
      let identityMode='eligible';
      await screen.route('**/api/integration/customer-identity',route=>{const body=route.request().postDataJSON();
        const reply=(value,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
        if(body.action==='history')return reply({ok:true,history:[],dismissed:[]});
        if(body.action==='check')return identityMode==='error'?reply({ok:false},500):reply({ok:true,blocks:identityMode==='blocked'?[{code:'external',message:'x'}]:[],reversible:false,sourceLinked:identityMode==='blocked',targetLinked:false});
        return reply({ok:true,deliveriesMoved:1,id:'fixture-merge'});});
      await screen.getByRole('button',{name:'Voltar ao resumo',exact:true}).click();
      await capture('v06-central',screen.getByRole('button',{name:'Iniciar revisão guiada',exact:true}),true);
      const guide=screen.getByRole('dialog',{name:'Unificar clientes'});
      for(const [mode,state,anchor] of [['blocked','v03-impedimento',()=>guide.getByText('Precisamos preservar um vínculo')],['error','v02-erro',()=>guide.getByRole('button',{name:'Tentar conferir de novo'})],['eligible','v02-revisao',()=>guide.getByRole('button',{name:'Conferir e unificar'})]]){
        identityMode=mode;
        await screen.getByRole('button',{name:'Iniciar revisão guiada',exact:true}).click();
        await capture(state,anchor(),true);
        if(mode!=='eligible')await guide.getByRole('button',{name:'Voltar',exact:true}).click();
      }
      await guide.getByRole('button',{name:'Conferir e unificar'}).click();
      await capture('v04-previa',guide.getByRole('button',{name:'Confirmar unificação'}),true);
      await guide.getByRole('button',{name:'Confirmar unificação'}).click();
      await capture('v05-concluido',guide.getByText('Clientes unificados'),true);
      await screen.unroute('**/api/integration/customer-identity');
      // R19: cobertura efetiva. Toda tela ainda sem captura própria é aberta, fotografada e medida.
      {
        const inventory=require(path.join(root,'scripts/lib/quality-coverage.json'));
        const sweep=[];
        for(const [route,status] of Object.entries(inventory)){
          if(status==='laboratorio')continue;
          try{
            await visit(route);
            await screen.waitForLoadState('load');
            await screen.waitForTimeout(1500);
            const measured=await screen.evaluate(()=>{
              const tiny=[];
              for(const el of document.body.querySelectorAll('*')){
                const own=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
                if(!own||!el.getClientRects().length||el.closest('nextjs-portal,.sr-only'))continue;
                const size=parseFloat(getComputedStyle(el).fontSize);
                if(size<11)tiny.push(size+'px '+el.textContent.trim().slice(0,30));
              }
              return {overflow:document.documentElement.scrollWidth>innerWidth+1,tiny:tiny.slice(0,5),text:document.body.innerText.trim().slice(0,80)};
            });
            await screen.screenshot({path:path.join(artifacts,'sweep'+route.replace(/\//g,'-')+'-'+width+'.png')});
            sweep.push({route,...measured});
          }catch(error){sweep.push({route,error:String(error.message).slice(0,120)});}
        }
        fs.writeFileSync(path.join(artifacts,'sweep-'+width+'.json'),JSON.stringify(sweep,null,1));
        const broken=sweep.filter(r=>r.error||r.overflow||r.tiny?.length);
        console.log('R19_SWEEP width='+width+' telas='+sweep.length+' com_problema='+broken.length+' '+JSON.stringify(broken.map(r=>[r.route,r.error||(r.overflow?'overflow':r.tiny[0])])));
        assert.equal(sweep.filter(r=>r.overflow||r.tiny?.length).length,0,'R19: telas com texto miúdo ou transbordo');
      }
      await visit('/loja/caixa-de-entrada?aba=site');
      await screen.getByRole('button',{name:/^Importar/}).click();
      for(const state of ['Conferido','Possível duplicado','Revisar pedido'])await screen.getByText(state,{exact:true}).first().waitFor();
      await capture('master-lote',screen.getByText('Pedido teste 0',{exact:true}),true);
      await visit('/estoque/contagem');
      await screen.getByLabel(/Saldo conferido de/).first().fill('7');
      await screen.getByText(/Diferença: [−+]/).first().waitFor();
      await capture('st02-count',screen.getByRole('heading',{name:'Conferência',exact:true}),true);
      await screen.getByRole('button',{name:'Revisar conferência',exact:true}).click();
      await screen.getByRole('dialog',{name:'Revisar conferência'}).getByRole('button',{name:'Confirmar ajustes de estoque'}).waitFor();
      await capture('st02-count-review',screen.getByRole('dialog',{name:'Revisar conferência'}),true);
      // R15: conferência com 1, 5, 20 e 50 produtos; zero é contagem, vazio é não conferido; rascunho recuperado.
      for(const total of [1,5,20,50]){
        await screen.evaluate(n=>{localStorage.clear();sessionStorage.setItem('r85:stock-many',String(n));},total);
        await visit('/estoque/contagem');
        const inputs=screen.getByLabel(/Saldo conferido de/);
        await screen.getByText('0 de '+total,{exact:true}).waitFor();
        assert.equal(await inputs.count(),total,'all products listed, n='+total);
        await inputs.first().fill('0');
        await screen.getByText('1 de '+total,{exact:true}).waitFor();
        const review=screen.getByRole('button',{name:'Revisar conferência',exact:true});
        const box=await review.boundingBox();
        assert(box && box.y+box.height<=screen.viewportSize().height+1,'review action reachable without scrolling, n='+total);
        assert(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'count without horizontal overflow, n='+total);
        await screen.waitForTimeout(900);
        await screen.reload({waitUntil:'domcontentloaded'});
        await screen.getByText('1 de '+total,{exact:true}).waitFor();
        assert.equal(await inputs.first().inputValue(),'0','draft keeps counted zero, n='+total);
        await review.click();
        const sheet=screen.getByRole('dialog',{name:'Revisar conferência'});
        await sheet.getByRole('textbox',{name:/Justificativa de/}).waitFor();
        assert.equal(await sheet.getByRole('textbox',{name:/Justificativa de/}).count(),1,'only the divergent product, n='+total);
        assert(await sheet.getByRole('button',{name:'Confirmar ajustes de estoque'}).isDisabled(),'reason required, n='+total);
      }
      await screen.evaluate(()=>{sessionStorage.removeItem('r85:stock-many');localStorage.clear();});
      console.log('DFL_R15_COUNT_SCALE_PASS width='+width);
      // R15 CP09–CP11: o Ligeiro resume o preço e a comparação só abre quando pedida.
      await screen.evaluate(()=>{localStorage.clear();sessionStorage.setItem('r85:price-history','1');});
      await visit('/abastecimentos/novo');
      await screen.locator('button').filter({hasText:'Selecionar produto'}).first().click();
      const chooser=screen.getByRole('dialog',{name:'Selecionar produto de estoque'});
      await chooser.getByRole('button',{name:/Refrigerante Fixture Normal/}).click();
      await chooser.waitFor({state:'hidden'});
      await screen.getByRole('textbox',{name:/Preço por/}).first().fill('900');
      const insight=screen.getByRole('region',{name:'Análise de preços do Ligeiro'});
      await insight.getByText(/abaixo do preço de referência/).waitFor();
      await screen.getByText('Rascunho salvo',{exact:true}).waitFor();
      await screen.getByText('Responsável pela compra').waitFor();
      await capture('r15-purchase-insight',insight,true);
      await insight.getByRole('button',{name:'Ver comparação de preços'}).click();
      const prices=screen.getByRole('dialog',{name:'Ligeiro'});
      // O nome do diálogo e a sugestão seguem o desenho 04 aprovado.
      await prices.getByText('Economia identificada nesta compra').waitFor();
      await prices.getByRole('button',{name:/Refrigerante Fixture Normal/}).click();
      await prices.getByText('Comparação por fornecedor').waitFor();
      await prices.getByText('Minha sugestão').waitFor();
      assert.equal(await screen.getByText('Total da compra',{exact:true}).count(),1,'total da compra aparece uma vez');
      await capture('r15-price-comparison',prices,true);
      await screen.evaluate(()=>{sessionStorage.removeItem('r85:price-history');localStorage.clear();});
      console.log('DFL_R15_PRICE_INSIGHT_PASS width='+width);
      // R15 OI12: realocar mostra origem, destino e o que muda; nada grava sem confirmação.
      await screen.evaluate(()=>sessionStorage.setItem('r15:reallocate','1'));
      await visit('/entregas/details?id=fixture-stop');
      await screen.getByRole('button',{name:/Mais/}).last().click();
      await screen.getByRole('menuitem',{name:'Realocar entrega'}).click();
      const realloc=screen.getByRole('dialog',{name:'Realocar entrega'});
      await realloc.getByText('Carlos Laboratório').waitFor();
      await realloc.getByRole('button',{name:'Confirmar realocação'}).waitFor();
      await capture('r15-reallocate',realloc,true);
      await screen.evaluate(()=>sessionStorage.removeItem('r15:reallocate'));
      console.log('DFL_R15_REALLOCATE_UI_PASS width='+width);
      await visit('/confirmacoes');
      await screen.getByText('Modo sequencial',{exact:true}).waitFor();
      await capture('op17-workspace',screen.getByRole('heading',{name:'Central de Confirmações'}),true);
      assert(await screen.getByRole('heading',{name:'Central de Confirmações'}).evaluate(el=>el.clientWidth>130 && el.scrollWidth<=el.clientWidth+1),'iFood header retains readable width');
      await screen.getByText('Modo sequencial',{exact:true}).click();
      await screen.waitForURL(u=>u.pathname==='/confirmar' && !!u.searchParams.get('pendingId'));
      await capture('master-next',screen.getByRole('heading',{name:'Portal do entregador'}));
      await visit('/entregas/details?id=fixture-ifood');
      const individual=screen.getByText('Confirmação iFood',{exact:true}).first();
      await individual.scrollIntoViewIfNeeded();
      await capture('op17-individual',individual);
      await visit('/entregas/details?id=fixture-stop');
      const individualMessage=screen.getByRole('button',{name:'Mensagem para o entregador',exact:true});
      await individualMessage.click();
      assert.equal(await individualMessage.getAttribute('aria-expanded'),'true');
      await individualMessage.evaluate(el=>el.scrollIntoView({block:'start'}));
      await capture('op12-message',individualMessage);
      await screen.locator('#order-tab-mensagens').click();
      const contact=screen.getByRole('region',{name:'Comunicação do pedido'});
      await contact.scrollIntoViewIfNeeded();
      await capture('op12-contact',contact);
      await contact.getByText('Destinatário e consentimento').click();
      await contact.getByRole('button',{name:'Corrigir telefone'}).click();
      await capture('ci05-phone',screen.getByLabel('Novo telefone',{exact:true}));
      await visit('/clientes/details?id=fixture-customer');
      await screen.getByRole('button',{name:'Registrar ocorrência',exact:true}).click();
      const attention=screen.getByRole('group',{name:'Categoria da experiência'}).getByRole('button').nth(2);
      await attention.click();
      assert.equal(await attention.getAttribute('aria-pressed'),'true');
      await capture('op19-attention',attention);
await screen.locator('textarea[aria-describedby="review-length"]').fill('Educado');
assert(await screen.getByRole('button',{name:'Salvar registro'}).isDisabled());
assert.match(await screen.locator('#review-length').innerText(),/Faltam 5/);
      await visit('/loja');
      await screen.getByRole('button',{name:'Programação semanal',exact:true}).click();
      await screen.getByRole('button',{name:/^Segunda-feira/}).first().click();
      const nextDay=screen.getByRole('button',{name:'Terça-feira',exact:true}).last();
      await nextDay.click();
      assert.equal(await nextDay.getAttribute('aria-pressed'),'true');
      await capture('ctx07-hours',screen.getByText('Fechamento previsto no dia seguinte.',{exact:true}));
      await visit('/loja');
      await screen.getByRole('button',{name:'Programação semanal',exact:true}).click();
      await screen.getByRole('button',{name:/^Feriados/i}).first().click();
      await screen.getByText(/12.02.2030 · Horário especial/).click();
      await capture('master-exception',screen.getByRole('button',{name:'Salvar exceção'}));
    }finally{await isolated.close();}
  }
  await ctx.close();
  console.log('R85_BROWSER_PASS width='+width+' Home commercial labels and return, filtered driver shortcuts, route card and return, stock compact panels, real filter drawer, supplier identity, physical stock, customer relational link, focused form and draft guard');
 }
}finally{if(browser)await browser.close();server.kill('SIGTERM');fs.writeFileSync(path.join(artifacts,'next.log'),log);}
})().catch(e=>{console.error(e);process.exitCode=1;});
