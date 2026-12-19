const {session,SP}=require('./login.cjs');
(async()=>{const {b,ctx}=await session();const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message.slice(0,120)));
await p.goto('http://localhost:3111/entregas/details?id=k1',{waitUntil:'domcontentloaded',timeout:120000});await p.waitForTimeout(13000);
const btn=p.getByRole('button',{name:'Iniciar preparo'});
await Promise.allSettled([btn.click({noWaitAfter:true}),btn.click({noWaitAfter:true,force:true}),btn.dblclick({force:true})]);
await p.waitForTimeout(4000);await p.screenshot({path:SP+'/prep2.png'});console.log('pageerrors',errs.length);
await b.close()})().catch(e=>{console.log('ERR',e.message);process.exit(1)});
