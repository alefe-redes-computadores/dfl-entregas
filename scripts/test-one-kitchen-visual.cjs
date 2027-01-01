'use strict';
// Actual production components in a disposable archive; isolated visual fixtures only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
if(process.env.CI!=='true'||!process.env.RUNNER_TEMP||process.env.ONE_KITCHEN_VISUAL!=='1')throw Error('Disposable CI visual gate required');
const root=process.cwd(),temp=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP,'one-kitchen-')),app=path.join(temp,'app');
fs.mkdirSync(app);
const archive=path.join(temp,'source.tar');
execFileSync('git',['archive','--format=tar','-o',archive,'HEAD']);
execFileSync('tar',['-xf',archive,'-C',app]);fs.rmSync(archive);
fs.symlinkSync(path.join(root,'node_modules'),path.join(app,'node_modules'),'dir');
const write=(filename,content)=>fs.writeFileSync(path.join(app,filename),content);
write('app/layout.tsx',`import './globals.css';export default function Layout({children}:{children:React.ReactNode}){return <html lang="pt-BR" className="dark"><body>{children}</body></html>}`);
fs.mkdirSync(path.join(app,'app/one-kitchen-visual'),{recursive:true});
write('app/one-kitchen-visual/page.tsx',`'use client';
import {useState} from 'react';
import {PreparationReviewNotice} from '@/components/deliveries/PreparationReviewNotice';
import {RouteDepartureChecklist} from '@/components/routes/RouteDepartureChecklist';
import {buildRouteShareCard} from '@/lib/route-share-card';
import {partialDeparturePatch} from '@/lib/operation/route-departure-readiness';
import type {Route,Delivery} from '@/types';
const route={id:'fixture-route',name:'Rota de teste',status:'aberta',change_money:0} as Route;
const review={event_id:'fixture-review',occurred_at:'2026-12-20T10:00:00Z',added:1,removed:1,tasks:[{id:'add',kind:'added' as const,item_key:'new',label:'2x Combo atualizado',details:['2x Lanche','1x Fanta 1L']},{id:'remove',kind:'removed' as const,item_key:'old',label:'1x Combo anterior',details:['1x Lanche']} ]};
export default function VisualFixture(){
 const [ack,setAck]=useState(false),[open,setOpen]=useState(false),[card,setCard]=useState(''),[labels,setLabels]=useState<string[]>([]);
 const [savedRoute,setSavedRoute]=useState<Route>(route);
 const current={...review,...(ack?{acknowledged_at:'2026-12-20T10:01:00Z'}:{})};
 const delivery={id:'fixture-order',route_id:route.id,order_id:'TEST-01',customer_name:'Cliente sintético',address_string:'Endereço sintético',completed:false,origin:'loja',fulfillment_mode:'delivery',source_system:'dfl_site',value:30,customer_charge:30,is_paid:true,payment_method:'pix',drinks:'2x Fanta 1L',preparation_review:current} as Delivery;
 const generate=async()=>{
   const texts:string[]=[];
   const proto=CanvasRenderingContext2D.prototype,original=proto.fillText;
   proto.fillText=function(text,x,y,maxWidth){texts.push(String(text));return maxWidth===undefined?original.call(this,text,x,y):original.call(this,text,x,y,maxWidth);};
   try{
     const output=await buildRouteShareCard(route,[delivery,{...delivery,id:'fixture-extra',order_id:'TEST-02',customer_name:'Outro cliente sintético',address_string:'Outro endereço sintético',drinks:'1x Fanta 1L'}],'Loja sintética');
     setCard(output.dataUrl);setLabels(texts);
   }finally{proto.fillText=original;}
 };
 return <main className="mx-auto max-w-md space-y-4 p-4"><PreparationReviewNotice review={current} busy={false} onAcknowledge={()=>setAck(true)}/><button type="button" onClick={()=>setOpen(true)} className="min-h-11 w-full rounded-xl bg-zinc-800 text-sm text-zinc-100">Abrir expedição de laboratório</button><button type="button" onClick={()=>void generate()} className="min-h-11 w-full rounded-xl bg-zinc-800 text-sm text-zinc-100">Gerar imagem de conferência</button>{card&&<img alt="Checklist gerado" src={card} data-labels={JSON.stringify(labels)} className="w-full"/>}{open&&<RouteDepartureChecklist route={savedRoute} deliveries={[delivery]} getCustomerById={()=>undefined} onClose={()=>setOpen(false)} onConfirm={()=>{}} onPrepare={()=>{}} onSavePartial={(expected,receipts)=>{setSavedRoute({...savedRoute,...partialDeparturePatch(savedRoute,[delivery],expected,receipts,'2026-12-20T10:02:00Z')});setOpen(false);}} isPrivacyMode/>}</main>;
}`);
const env={PATH:process.env.PATH,HOME:process.env.HOME,CI:'true',NODE_ENV:'development',NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_FIREBASE_API_KEY:'fixture-not-a-real-key',NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:'fixture.invalid',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'demo-one-kitchen-visual',NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:'fixture.invalid',NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:'1234567890',NEXT_PUBLIC_FIREBASE_APP_ID:'1:1234567890:web:fixture'};
const port=4872,url='http://127.0.0.1:'+port;
const server=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port',String(port)],{cwd:app,env,stdio:['ignore','pipe','pipe']});
let log='';for(const stream of [server.stdout,server.stderr])stream.on('data',d=>{log+=d;process.stdout.write(d)});
const artifacts=path.join(root,'one-kitchen-visual-evidence');fs.mkdirSync(artifacts,{recursive:true});
(async()=>{
 const {chromium}=require(path.join(process.env.RUNNER_TEMP,'r85-playwright','node_modules','playwright'));
 let browser;
 try{
  for(let i=0;i<90&&!log.includes('Ready');i++){if(server.exitCode!==null)throw Error('Next exited');await new Promise(r=>setTimeout(r,1000));}
  browser=await chromium.launch({headless:true});
  for(const width of [320,390,768]){
   const ctx=await browser.newContext({viewport:{width,height:800},deviceScaleFactor:1});
   await ctx.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
   const page=await ctx.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.goto(url+'/one-kitchen-visual',{waitUntil:'networkidle',timeout:90000});
   const review=page.getByRole('region',{name:'Revisão de preparo'});
   await review.getByRole('button',{name:'Confirmar revisão conferida'}).waitFor();
   assert(await review.getByRole('button',{name:'Confirmar revisão conferida'}).isDisabled());
   assert(await review.getByText('2x Combo atualizado').isVisible());
   assert(await review.getByText('1x Combo anterior').isVisible());
   await page.screenshot({path:path.join(artifacts,'review-'+width+'.png'),fullPage:true});
   await page.getByRole('button',{name:'Abrir expedição de laboratório'}).click();
   const dialog=page.getByRole('dialog',{name:'Conferir saída'});
   await dialog.getByRole('status',{name:'Revisões de preparo'}).waitFor();
   assert.equal(await dialog.getByRole('button',{name:'Salvar conferência para sair depois'}).count(),0,'incomplete checklist shows only partial-save secondary action');
   const partial=dialog.getByRole('button',{name:'Salvar conferência parcial'});
   assert(await partial.isDisabled());
   assert(await dialog.getByRole('button',{name:'Iniciar rota'}).isDisabled());
   assert(await dialog.getByRole('button',{name:/Pedido #TEST-01/}).isVisible());
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document must not overflow');
   await dialog.getByRole('checkbox',{name:/Bebidas/}).click();
   assert(await partial.isEnabled(),'checked task enables partial save');
   await partial.click();
   await dialog.waitFor({state:'hidden'});
   await page.getByRole('button',{name:'Abrir expedição de laboratório'}).click();
   await dialog.waitFor();
   assert(await dialog.getByRole('checkbox',{name:/Bebidas/}).isChecked(),'saved beverage task restored after closing modal');
   assert(!await dialog.getByRole('checkbox',{name:/Pedidos e embalagens/}).isChecked(),'unchecked package task not invented on reload');
   assert(await dialog.getByRole('button',{name:'Iniciar rota'}).isDisabled(),'partial receipt cannot unlock departure');
   const pendingBoxes=dialog.getByRole('checkbox');
   for(let i=0;i<await pendingBoxes.count();i++)if(!await pendingBoxes.nth(i).isChecked())await pendingBoxes.nth(i).click();
   assert(await dialog.getByRole('button',{name:'Iniciar rota'}).isDisabled(),'checking packages cannot bypass revision');
   await dialog.getByRole('status',{name:'Revisões de preparo'}).waitFor();
   // Contador e barra contam a mesma coisa: itens completos, barra cheia (aguarda a animação).
   await dialog.getByText('3 de 3 itens').waitFor();
   await dialog.getByRole('progressbar',{name:'Itens conferidos'}).evaluate(async bar=>{
    await Promise.all(bar.firstElementChild.getAnimations().map(a=>a.finished));
    if(Math.abs(bar.firstElementChild.getBoundingClientRect().width-bar.clientWidth)>1)throw Error('full count must paint a full bar');
   });
   await page.screenshot({path:path.join(artifacts,'dispatch-pending-'+width+'.png')});
   await dialog.getByRole('button',{name:'Fechar checklist'}).click();
   await review.getByRole('checkbox').nth(0).check();
   assert(await review.getByRole('button',{name:'Confirmar revisão conferida'}).isDisabled());
   await review.getByRole('checkbox').nth(1).check();
   await review.getByRole('button',{name:'Confirmar revisão conferida'}).click();
   await review.waitFor({state:'hidden'});
   await page.getByRole('button',{name:'Abrir expedição de laboratório'}).click();
   await dialog.waitFor();
   assert.equal(await dialog.getByRole('status',{name:'Revisões de preparo'}).count(),0);
   assert(await dialog.getByRole('checkbox',{name:/Bebidas/}).isChecked(),'unrelated kitchen ACK preserves beverage receipt');
   const boxes=dialog.getByRole('checkbox');
   for(let i=0;i<await boxes.count();i++)if(!await boxes.nth(i).isChecked())await boxes.nth(i).click();
   assert(await dialog.getByRole('button',{name:'Salvar conferência para sair depois'}).isEnabled());
   assert(await dialog.getByRole('button',{name:/(Tudo conferido.*|^)Iniciar rota( sem confirmar.*)?$/}).isEnabled());
   await dialog.getByRole('progressbar',{name:'Itens conferidos'}).evaluate(async bar=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await Promise.all(bar.firstElementChild.getAnimations().map(animation=>animation.finished));
    if(Math.abs(bar.firstElementChild.getBoundingClientRect().width-bar.clientWidth)>1)throw Error('Completed progress bar is not full');
   });
   await page.screenshot({path:path.join(artifacts,'dispatch-ready-'+width+'.png')});
   await dialog.getByRole('button',{name:'Fechar checklist'}).click();
   if(width===390){
    await page.getByRole('button',{name:'Gerar imagem de conferência'}).click();
    const img=page.getByRole('img',{name:'Checklist gerado'});await img.waitFor();
    const data=await img.getAttribute('src'),labels=JSON.parse(await img.getAttribute('data-labels'));
    assert(labels.some(value=>value.includes('3× FANTA 1L')),'image must aggregate actual units, not count text labels');
    assert(labels.every(value=>!value.includes('undefined')),'no missing driver placeholder leaks');
    assert(labels.some(value=>value.includes('Nada a cobrar na entrega')),'zero collection must not create instructions to collect');
    assert(labels.every(value=>!value.includes('× 2x FANTA')),'no duplicate quantity prefix');
    fs.writeFileSync(path.join(artifacts,'checklist-imagem.png'),Buffer.from(data.split(',')[1],'base64'));
   }
   assert.deepEqual(errors,[]);await ctx.close();
  }
  console.log('ONE actual review and departure components: 320/390/768, gate, acknowledgement presentation, partial save/reopen, kitchen gate, no overflow PASS');
 }finally{if(browser)await browser.close();server.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1});
