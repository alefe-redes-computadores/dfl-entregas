/** Mensagens do motoboy com 1, 3, 5, 10 e 20 entregas: completas, compactas e com a mesma verdade financeira. */
const assert=require('node:assert/strict'),M=require('./helpers/driver-message.cjs');
(async()=>{
for(const n of [1,3,5,10,20]){
  const list=Array.from({length:n},(_,i)=>M.order({id:'d'+i,order_id:String(100+i),order_index:i+1,customer_name:'Cliente '+(i+1),address_string:`Rua ${i+1}, ${10+i} - Centro`,
    payment_method:i%3===0?'dinheiro':i%3===1?'pix':undefined,...(i%4===3?{receipt_authority:'platform',is_paid:true,payment_state:'paid',payment_method:undefined}:{}),origin:i%2?'ifood':'loja',ifood_id:i%2?String(12345600+i):undefined,confirmation_code:i%2?'1234':undefined}));
  const out=await M.generateRouteMessages({id:'r',name:'Rota 7',change_money:50},list,'Loja, 1',()=>undefined,undefined,'motoboy','compact');
  assert.equal(out.success,true);
  const [route]=out.messages;
  list.forEach((d,i)=>{const block=route.split(/\n\n+/).find(part=>part.includes(`Cliente ${i+1}*`));assert.ok(block,`pedido ${i+1} presente (${n})`);
    if(i%4===3)assert.doesNotMatch(block,/(?<!não )cobrar|dinheiro|troco|maquininha|pix/i,'plataforma sem cobrança');
    else if(i%3===2)assert.match(block,/forma a confirmar/,'forma ausente não vira dinheiro');});
  for(const text of out.messages){assert.doesNotMatch(text,/undefined|\bnull\b|NaN|──/);assert.doesNotMatch(text,/\n\n\n/);assert.ok(text.split(M.IFOOD_DRIVER_CONFIRMATION_URL).length<=2,'portal uma vez');}
  assert.match(route,/https:\/\/www\.google\.com\/maps\//);
  // Teto de linhas: cabeçalho e roteiro fixos, até cinco linhas por pedido e um link por trecho.
  assert.ok(route.split('\n').length<=14+n*6,`compacta com ${n}: ${route.split('\n').length} linhas`);
}
console.log('Mensagens compactas: 1, 3, 5, 10 e 20 entregas completas, sem repetição de portal nem cobrança indevida.');
})().catch(error=>{console.error(error);process.exit(1);});
