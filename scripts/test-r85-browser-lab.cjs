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
import {DFL_SUPERADMIN_UID} from '@/lib/access/roles';
import {saoPauloDateKey} from '@/lib/reports/time';
export function AuthGuard({children}:{children:React.ReactNode}){
 const [ready,setReady]=useState(false);
 useEffect(()=>{
 const now=new Date().toISOString();
 const day=saoPauloDateKey(new Date(now));
 const delivery=(id:string,origin:string,mode:string,name:string,completed=false)=>({id,origin,fulfillment_mode:mode,customer_name:name,customer_id:'fixture-customer',route_id:mode==='delivery'?'fixture-route':'',value:50,customer_charge:50,completed,payment_method:'pix',is_paid:completed,address_string:'Rua Laboratório, 1',maps_link:'',created_at:now,operational_date:day,completed_at:completed?now:undefined,order_id:id,order_index:0});
 const product=(id:string,name:string,quantity:number)=>({id,name,category:'Bebidas',unit:'un' as const,current_quantity:quantity,minimum_quantity:3,active:true,created_at:now,updated_at:now});
 useAppStore.setState({authLoaded:true,hasHydrated:true,isSyncing:false,syncError:false,initData:async()=>{},user:{uid:DFL_SUPERADMIN_UID,displayName:'Operador Laboratório'} as any,stockProducts:[product('fixture-zero','Refrigerante Fixture Zero',0),product('fixture-ok','Refrigerante Fixture Normal',12)],stockMovements:[],stockSupplies:[],teamMembers:[{id:'fixture-buyer',name:'Comprador Laboratório',role:'compras',active:true,created_at:now,updated_at:now}],stockSuppliers:[{id:'fixture-bakery',name:'Padaria Laboratório',type:'padaria',active:true,created_at:now,updated_at:now}],selectedDate:new Date(now),routes:[{id:'fixture-route',name:'Rota Laboratório',status:'aberta',motoboy_name:'Entregador Laboratório',motoboy_id:'fixture-driver',change_money:0,created_at:now,operational_date:day},...Array.from({length:3},(_,i)=>({id:'fixture-closed-'+i,name:'Histórico Laboratório '+i,status:'fechada',motoboy_name:'Entregador Laboratório',motoboy_id:'fixture-driver',change_money:0,created_at:now,operational_date:day,end_time:new Date(Date.parse(now)-(i+1)*60000).toISOString()}))],deliveries:[delivery('fixture-ifood','ifood','external_delivery','p0d130050829'),delivery('fixture-99','food99','external_delivery','Pedido Noventa'),delivery('fixture-keeta','keeta','external_delivery','Pedido Keeta'),delivery('fixture-pickup','loja','pickup','Cliente Laboratório',true),delivery('fixture-stop','loja','delivery','Cliente Laboratório')] as any,customers:[{id:'fixture-customer',name:'Cliente Laboratório',phone:'34999990000',origin:'loja',avatar:'package-violet'} as any],motoboys:[{id:'fixture-driver',name:'Entregador Laboratório',active:true,avatar:'users-amber'}]});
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
  const page=await ctx.newPage();page.setDefaultTimeout(25000);
  page.on('pageerror',error=>console.error('R85_BROWSER_PAGE_ERROR',error.stack||error.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
  const commercial=page.getByRole('heading',{name:'Pedidos na loja'}).locator('xpath=ancestor::section[1]');
  await commercial.getByText('1 iFood',{exact:true}).waitFor();
  await commercial.getByText('1 99Food',{exact:true}).waitFor();
  await commercial.getByText('1 Keeta',{exact:true}).waitFor();
  await commercial.getByText('Cliente iFood',{exact:true}).waitFor();
  assert.equal(await commercial.getByText('p0d130050829',{exact:true}).count(),0);
  await commercial.getByText('Entrega iFood',{exact:true}).waitFor();
  const completed=page.getByRole('region',{name:'Pedidos da loja concluídos'});
  await completed.getByRole('button',{name:/Retiradas e pedidos concluídos/}).click();
  await completed.getByText('Pedido da loja',{exact:true}).waitFor();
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
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await completed.getByText('Pedido da loja',{exact:true}).waitFor();
  try{await page.waitForFunction(y=>Math.abs(window.scrollY-y)<24,departureScroll);}catch(error){console.error('R85_SCROLL_RESTORE',await page.evaluate(()=>({actual:window.scrollY,height:document.documentElement.scrollHeight,stored:sessionStorage.getItem('dfl:r78:scroll:/')})),{homeScroll,departureScroll});throw error;}
  const route=page.locator('[data-dfl-op-route="true"]');
  const routeHeader=route.getByRole('button',{name:/Rota Laboratório.*detalhes da rota/});
  if(await routeHeader.getAttribute('aria-expanded')!=='true')await routeHeader.click();
  await route.getByRole('button',{name:'Consultar acerto'}).waitFor();
  await route.getByRole('button',{name:'Abrir ficha do pedido',exact:true}).waitFor();
  assert.equal(await route.getByRole('button',{name:'Abrir ficha do pedido',exact:true}).count(),1);
  await page.getByRole('button',{name:'Entregador Laboratório',exact:true}).click();
  const driverActions=page.getByRole('navigation',{name:'Ações do motoboy filtrado'});
  await driverActions.getByRole('button',{name:/Perfil/}).waitFor();
  assert.equal(await route.getByRole('button',{name:'Consultar acerto'}).count(),0,'no duplicate settlement shortcut when driver filtered');
  await driverActions.getByRole('button',{name:/Perfil/}).click();
  await page.waitForURL(u=>u.pathname==='/motoboys/details'&&u.searchParams.get('id')==='fixture-driver');
  await page.getByRole('button',{name:'Voltar para motoboys'}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await driverActions.getByRole('button',{name:/Perfil/}).waitFor();
  await page.getByRole('button',{name:'Equipe Toda',exact:true}).click();
  await routeHeader.waitFor();
  if(await routeHeader.getAttribute('aria-expanded')!=='true')await routeHeader.click();
  await route.getByRole('button',{name:'Abrir ficha do pedido',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/entregas/details'&&u.searchParams.get('id')==='fixture-stop');
  await page.getByRole('heading',{name:'Cliente Laboratório'}).waitFor();
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/');
  await routeHeader.waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-dfl-op-route="true"]')?.getAttribute('data-dfl-op-route-expanded')==='true');
  assert.equal(await routeHeader.getAttribute('aria-expanded'),'true','route expanded state retained after navigation');
  // Exercise the actual nested return chain (not a simulated URL-only helper).
  await route.getByRole('button',{name:'Ver detalhes da rota',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/rotas/details'&&u.searchParams.get('id')==='fixture-route'&&u.searchParams.get('returnTo')==='/');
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
  await history.getByRole('button',{name:/Ver mais 1 rota/}).click();
  const closed=history.getByRole('button',{name:/Consultar histórico da Histórico Laboratório 2/});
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
  await filters.getByRole('button',{name:/Ver 1 produto/}).click();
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
  await page.goto(base+'/abastecimentos/novo',{waitUntil:'domcontentloaded',timeout:120000});
  try {
    await page.getByRole('heading',{name:'Nova compra'}).waitFor();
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
    await supplierDialog.getByRole('button',{name:/Padaria Laboratório/}).click();
    await supplierDialog.waitFor({state:'hidden'});
    await supplierPicker.locator('[data-supplier-icon="bread"]').waitFor();
    assert.match(await supplierPicker.innerText(),/Padaria Laboratório/);
    const productPicker=page.locator('button').filter({hasText:'Selecionar produto'}).first();
    await productPicker.click();
    const productDialog=page.getByRole('dialog',{name:'Selecionar produto de estoque'});
    await productDialog.getByRole('button',{name:/Refrigerante Fixture Normal/}).click();
    await productDialog.waitFor({state:'hidden'});
    const physical=page.locator('button').filter({hasText:'Refrigerante Fixture Normal'}).filter({hasText:'em estoque físico'});
    await physical.waitFor();
    assert.match(await physical.innerText(),/12\s*un em estoque físico/);
    await page.screenshot({path:path.join(artifacts,'purchase-'+width+'.png'),fullPage:true});
  } catch(error) {
    await page.screenshot({path:path.join(artifacts,'purchase-failure-'+width+'.png'),fullPage:true});
    console.error('R85_PURCHASE_FAILURE',await page.locator('body').innerText());throw error;
  }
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
  const editPage=await ctx.newPage();
  try {
    await editPage.goto(base+'/entregas/editar?id=fixture-stop',{waitUntil:'domcontentloaded',timeout:120000});
    const editPhone=editPage.getByPlaceholder(/WhatsApp/).first();
    await editPhone.waitFor();
    const editOpt=editPage.getByRole('checkbox',{name:'Avisar pelo WhatsApp',exact:true});
    await editOpt.waitFor();
    assert.equal(await editOpt.count(),1,'edit has only one opt-in');
    assert.equal(await editOpt.isChecked(),false,'editing an opted-out order does not silently activate notices');
    await editOpt.check();
    assert(await editOpt.isChecked(),'one selection authorizes current recipient on save');
    await editPhone.fill('34999990001');
    assert.equal(await editOpt.isChecked(),false,'changing existing phone invalidates old consent');
    await editOpt.check();
    assert(await editOpt.isChecked(),'new recipient can be explicitly authorized once');
    await editPhone.fill('(55) 34999-92756');
    assert.equal(await editOpt.count(),0,'invalid replacement cannot authorize');
  }finally{await editPage.close();}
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
  const mode=page.getByRole('group',{name:/Modalidade do pedido ifood/});
  await mode.getByRole('button',{name:'Retirada',exact:true}).click();
  await opt.waitFor();assert(await opt.isChecked(),'marketplace pickup has individual consent');
  await mode.getByRole('button',{name:'Parceira entrega',exact:true}).click();
  assert.equal(await opt.count(),0,'external delivery cannot obtain manual consent');
  await mode.getByRole('button',{name:'DFL entrega',exact:true}).click();
  await opt.waitFor();assert(await opt.isChecked(),'return to own logistics restores draft choice');
  await page.getByRole('button',{name:'Voltar aos pedidos'}).click();
  await page.getByRole('dialog',{name:'Pedido não salvo'}).waitFor();
  await page.getByRole('button',{name:'Continuar editando'}).click();
  await page.getByRole('dialog',{name:'Pedido não salvo'}).waitFor({state:'hidden'});
  assert.equal((await input.inputValue()).replace(/\D/g,''),before,'guard cancellation must preserve the phone');
  await page.screenshot({path:path.join(artifacts,'form-'+width+'.png'),fullPage:true});
  await page.getByRole('button',{name:'Voltar aos pedidos'}).click();
  await page.getByRole('button',{name:'Descartar e sair'}).click();
  await page.waitForURL(u=>u.pathname!=='/entregas/nova');
  // Cover the other principal R85 destinations at both portrait widths.
  for(const [url,title,file] of [
    ['/loja','Minha Loja','store'],
    ['/mais','Mais','more'],
    ['/mais/preferencias','Preferências','preferences'],
    ['/abastecimentos','Compras','purchases'],
    ['/clientes/inteligencia?cliente=fixture-customer','Inteligência de Clientes','customer-intelligence'],
    ['/motoboys/acerto?id=fixture-driver','Acerto do motoboy','settlement']
  ]){
    await page.goto(base+url,{waitUntil:'domcontentloaded',timeout:120000});
    await page.getByRole('heading',{name:title,exact:true}).waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow on '+url);
    await page.screenshot({path:path.join(artifacts,file+'-'+width+'.png'),fullPage:true});
  }
  const preview=page.getByRole('region',{name:'Prévia operacional do acerto'});
  await preview.getByRole('button',{name:'Simular pendentes'}).click();
  await preview.getByText('SIMULAÇÃO · NÃO RECEBIDO · NÃO QUITADO',{exact:true}).waitFor();
  assert.equal(await preview.count(),1,'simulation replaces values in the same operational card');
  assert(await page.getByRole('button',{name:'Desative a simulação para confirmar'}).isDisabled(),'simulated values cannot be settled');
  await page.screenshot({path:path.join(artifacts,'settlement-simulation-'+width+'.png'),fullPage:true});
  await preview.getByRole('button',{name:'Ver realizado'}).click();
  await preview.getByText('Operação confirmada',{exact:true}).waitFor();
  await ctx.close();
  console.log('R85_BROWSER_PASS width='+width+' Home commercial labels and return, filtered driver shortcuts, route card and return, stock compact panels, real filter drawer, supplier identity, physical stock, customer relational link, focused form and draft guard');
 }
}finally{if(browser)await browser.close();server.kill('SIGTERM');fs.writeFileSync(path.join(artifacts,'next.log'),log);}
})().catch(e=>{console.error(e);process.exitCode=1;});
