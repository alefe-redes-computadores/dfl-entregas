const fs=require('fs');
const path='app/motoboys/acerto/page.tsx';
const s=fs.readFileSync(path,'utf8');

const checks=[
  ['título semântico central',s.includes('const settlementTitle=')],
  ['explicação semântica central',s.includes('const settlementExplanation=')],
  ['loja com motoboy',s.includes('VALOR DA LOJA COM')],
  ['crédito da loja explícito',s.includes('permanece com R$')],
  ['crédito do motoboy explícito',s.includes('A loja permanece devendo R$')],
  ['quitação explícita',s.includes('Confirme somente se o valor já foi efetivamente pago ou recebido')&&s.includes("balanceDisposition==='carry_forward'")],
  ['acerto zerado explícito',s.includes('Nenhum valor ficou pendente')],
  ['WhatsApp usa resultado central',s.includes('`${settlementExplanation}`') || s.includes('settlementExplanation')],
  ['canvas usa título central',s.includes("const direction=data.settlementDirection") && s.includes("MOTOBOY DEVOLVE À LOJA")],
  ['canvas explicita dinheiro retido e estado real da conferência',s.includes("label:'Retido pelo motoboy',value:data.retainedCash") && s.includes("label:'Devolvido à loja',value:data.cashHandedOverAmount") && s.includes("existing?'ACERTO REGISTRADO':'PRÉVIA · AGUARDANDO CONFERÊNCIA'") && !s.includes("Dinheiro da rota conferido no caixa")],
  ['detalhe sem segundo negativo',s.includes("financeRow('Abatimentos'")],
  ['total abatimentos único',s.includes("financeRow('Abatimentos',`− R$ ${money(data.totalVales)}`")],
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
