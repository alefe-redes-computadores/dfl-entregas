const {session,SP}=require('./login.cjs');
async function create(p,n){
 await p.goto('http://localhost:3111/entregas/nova',{waitUntil:'domcontentloaded',timeout:120000});await p.waitForTimeout(11000);
 await p.getByRole('button',{name:'DFL',exact:true}).first().click();await p.waitForTimeout(600);
 const sel=p.locator('select').first();if(await sel.count())await sel.selectOption({label:/Rota 4/}).catch(async()=>{await sel.selectOption({index:1})});
 await p.getByPlaceholder('Nome, telefone, endereço ou pedido').fill('Fulano Duplicado');
 await p.getByPlaceholder('WhatsApp: (34) 99999-9999').fill('(11) 98888-7777');
 await p.getByPlaceholder(/Ex: Rua Zeca Mota/).fill('Rua Teste Unica, 321 - Centro');
 await p.getByPlaceholder('0,00').first().fill('35,00');
 await p.getByRole('button',{name:'Dinheiro'}).first().click();await p.getByText('Avisar pelo WhatsApp').first().click();await p.waitForTimeout(400);
 await p.screenshot({path:SP+'/nova_fill'+n+'.png',fullPage:true});
 await p.getByRole('button',{name:/Salvar entrega|Salvar e autorizar/}).click();
 await p.waitForTimeout(7000);console.log('after save',n,p.url().replace('http://localhost:3111',''));
}
(async()=>{const {b,ctx}=await session();const p=await ctx.newPage();
 await create(p,1);await create(p,2);await b.close()})().catch(e=>{console.log('ERR',e.message.slice(0,300));process.exit(1)});
