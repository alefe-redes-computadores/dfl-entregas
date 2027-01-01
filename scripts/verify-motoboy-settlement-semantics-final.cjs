const fs=require('fs');
const path='app/motoboys/acerto/page.tsx';
const s=fs.readFileSync(path,'utf8');

const checks=[
  ['título semântico central',s.includes('const settlementTitle=')],
  ['explicação semântica central',s.includes('const settlementExplanation=')],
  ['loja com motoboy',s.includes("'Dinheiro da loja com o motoboy'")],
  ['crédito da loja explícito',s.includes('permanece com R$')],
  ['crédito do motoboy explícito',s.includes('A loja permanece devendo R$')],
  ['quitação explícita',s.includes('Confirme somente se o valor já foi efetivamente pago ou recebido')&&s.includes("balanceDisposition==='carry_forward'")],
  ['prévia sem diferença nunca declara quitação',s.includes('Nada foi registrado nem quitado')&&!s.includes('Nenhum valor ficou pendente')&&!s.includes("'ACERTO ZERADO'")],
  ['WhatsApp usa resultado central',s.includes('`${settlementExplanation}`') || s.includes('settlementExplanation')],
  ['canvas usa título central',s.includes("const direction=data.settlementDirection") && s.includes("Você devolve à loja")],
  ['canvas explicita dinheiro retido e estado real da conferência',s.includes("label:CASH_TERMS.kept,value:data.retainedCash") && s.includes("label:CASH_TERMS.toReturn,value:data.cashHandedOverAmount") && s.includes("existing?'Quitação registrada':'Prévia · aguardando conferência'") && !s.includes("Dinheiro da rota conferido no caixa")],
  // Comunicação GOLD (27/12): item a item, com um único sinal dado pela direção.
  ['detalhe sem segundo negativo',s.includes("value:`${entry.direction==='addition'?'+':'−'} R$ ${money(entry.amount)}`")],
  ['cada abatimento uma única vez',(s.match(/\.\.\.previewEntries\(\)\.map\(/g)||[]).length===1&&!s.includes("name:'Abatimentos',value:")],
  ['prévia explicita total',s.includes('Total dos abatimentos')],
  ['líquido sem ambiguidade',s.includes('Líquido do motoboy')],
];

let failed=0;
for(const [name,ok] of checks){
  console.log(`${ok?'OK':'ERRO'}: ${name}`);
  if(!ok)failed++;
}

if(s.includes("detail(`${adjustmentKindLabel(item.kind)} · ${item.description.slice(0,25)}`,`- R$")){
  console.error('ERRO: detalhe do abatimento ainda parece uma segunda subtração');
  failed++;
}else{
  console.log('OK: composição do abatimento não repete sinal negativo');
}

if(failed){
  console.error(`\\n${failed} contrato(s) falharam.`);
  process.exit(1);
}
console.log('\\nACERTO SEMÂNTICA FINAL: contratos OK');
