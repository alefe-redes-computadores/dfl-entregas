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
patch('components/auth/AuthGuard.tsx',`'use client';
import {useEffect,useState} from 'react';
import {useAppStore} from '@/store/useAppStore';
export function AuthGuard({children}:{children:React.ReactNode}){
 const [ready,setReady]=useState(false);
 useEffect(()=>{
 const now=new Date().toISOString();
 const product=(id:string,name:string,quantity:number)=>({id,name,category:'Bebidas',unit:'un' as const,current_quantity:quantity,minimum_quantity:3,active:true,created_at:now,updated_at:now});
 useAppStore.setState({authLoaded:true,hasHydrated:true,isSyncing:false,syncError:false,initData:async()=>{},user:{uid:'fixture-user',displayName:'Operador Laboratório'} as any,stockProducts:[product('fixture-zero','Refrigerante Fixture Zero',0),product('fixture-ok','Refrigerante Fixture Normal',12)],stockMovements:[],stockSupplies:[],routes:[],deliveries:[],customers:[{id:'fixture-customer',name:'Cliente Laboratório',phone:'34999990000',origin:'loja'} as any],motoboys:[]});
 setReady(true);
 },[]);
 return ready?<>{children}</>:<p>Fixture isolada</p>;
}`);
for(const [file,name,def] of [['components/ClientInit.tsx','ClientInit',true],['components/NativeRuntime.tsx','NativeRuntime',false],['components/pwa/PwaRuntime.tsx','PwaRuntime',false],['components/StoreAutomation.tsx','StoreAutomation',false],['components/RouteOperations.tsx','RouteOperations',false],['components/SiteOrderNotificationWatcher.tsx','SiteOrderNotificationWatcher',false],['components/operation/ConnectivityRecovery.tsx','ConnectivityRecovery',false]]){
 patch(file,`'use client';\nexport ${def?'default ':''}function ${name}(){return null;}\n`);
}
const env={PATH:process.env.PATH,HOME:process.env.HOME,CI:'true',NODE_ENV:'development',NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_FIREBASE_API_KEY:'fixture-not-a-real-key',NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:'fixture.invalid',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'demo-r85-fixture',NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:'fixture.invalid',NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:'1234567890',NEXT_PUBLIC_FIREBASE_APP_ID:'1:1234567890:web:fixture'};
const port=31385,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port',String(port)],{cwd:app,env,stdio:['ignore','pipe','pipe']});
let log='';server.stdout.on('data',d=>{log+=d;process.stdout.write(d)});server.stderr.on('data',d=>{log+=d;process.stderr.write(d)});
const artifacts=path.join(root,'r85-browser-evidence');fs.mkdirSync(artifacts,{recursive:true});
(async()=>{
const {chromium}=require(path.join(process.env.RUNNER_TEMP,'r85-playwright','node_modules','playwright'));
let browser;
try{
 for(let i=0;i<90&&!log.includes('Ready');i++){if(server.exitCode!==null)throw Error('Next exited');await new Promise(r=>setTimeout(r,1000));}
 browser=await chromium.launch({headless:true});
 for(const width of [320,390]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block',timezoneId:'America/Sao_Paulo'});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===base?route.continue():route.abort('blockedbyclient')});
  const page=await ctx.newPage();page.setDefaultTimeout(45000);
  await page.goto(base+'/estoque',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('button',{name:/Zerados/}).click();
  await page.getByText(/Filtro ativo: Zerado · 1 produto/).waitFor();
  const products=page.getByRole('region',{name:'Produtos do estoque'});
  await products.getByText('Refrigerante Fixture Zero',{exact:true}).waitFor();
  assert.equal(await products.getByText('Refrigerante Fixture Normal',{exact:true}).count(),0);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow in stock');
  await page.screenshot({path:path.join(artifacts,'stock-'+width+'.png'),fullPage:true});
  await page.goto(base+'/clientes/details?id=fixture-customer',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Cliente Laboratório'}).waitFor();
  await page.getByRole('button',{name:/Ver todos os pedidos de Cliente Laboratório/}).click();
  await page.waitForURL(u=>u.pathname==='/entregas'&&u.searchParams.get('customer')==='fixture-customer'&&u.searchParams.get('allDates')==='1');
  await page.goto(base+'/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});
  await page.getByRole('heading',{name:'Cadastrar pedido'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Abrir perfil'}).count(),0);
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
  await page.getByRole('button',{name:'Voltar aos pedidos'}).click();
  await page.getByRole('dialog',{name:'Pedido não salvo'}).waitFor();
  await page.getByRole('button',{name:'Continuar editando'}).click();
  await page.getByRole('dialog',{name:'Pedido não salvo'}).waitFor({state:'hidden'});
  assert.equal((await input.inputValue()).replace(/\D/g,''),before,'guard cancellation must preserve the phone');
  await page.screenshot({path:path.join(artifacts,'form-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Voltar aos pedidos'}).click();
  await page.getByRole('button',{name:'Descartar e sair'}).click();
  await page.waitForURL(u=>u.pathname!=='/entregas/nova');
  await ctx.close();
  console.log('R85_BROWSER_PASS width='+width+' stock, customer relational link, focused form and draft guard');
 }
}finally{if(browser)await browser.close();server.kill('SIGTERM');fs.writeFileSync(path.join(artifacts,'next.log'),log);}
})().catch(e=>{console.error(e);process.exitCode=1;});
