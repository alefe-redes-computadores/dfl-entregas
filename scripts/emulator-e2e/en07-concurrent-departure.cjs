const {session,SP}=require('./login.cjs');
async function open(ctx,name){const p=await ctx.newPage();p.on('pageerror',e=>console.log(name,'pageerror',e.message.slice(0,120)));
 await p.goto('http://localhost:3111/',{waitUntil:'domcontentloaded',timeout:120000});await p.waitForTimeout(12000);
 const card=p.locator('text=Rota 3').first();await card.scrollIntoViewIfNeeded().catch(()=>{});
 return p;}
(async()=>{const a=await session();const b=await session();
 const pa=await open(a.ctx,'A'),pb=await open(b.ctx,'B');
 for(const p of [pa,pb]){
  // abrir rota 3 se estiver recolhida e conferir saída da rota 3

  await p.getByText('Conferir saída').last().click();await p.waitForTimeout(1500);
  for(const t of ['Pedidos e embalagens','Dinheiro e troco','Destinos e instruções']){await p.getByText(t,{exact:true}).first().click().catch(()=>{});await p.waitForTimeout(300);}
 }
 const go=p=>p.getByText(/Tudo conferido · Iniciar rota|Iniciar rota sem confirmar/).first().click();
 await Promise.allSettled([go(pa),go(pb)]);
 await pa.waitForTimeout(7000);
 await pa.screenshot({path:SP+'/conc_a.png'});await pb.screenshot({path:SP+'/conc_b.png'});
 await a.b.close();await b.b.close();
})().catch(e=>{console.log('ERR',e.message);process.exit(1)});
