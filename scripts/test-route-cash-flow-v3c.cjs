const fs=require('fs');
const s=fs.readFileSync('lib/route-cash-flow.ts','utf8');
// Contratos textuais atualizados para a aritmética em centavos (mesma regra).
const required=[
 'cents(initialCash) + cents(tenderedCash) - plannedCashChangeCents',
 'Math.min(cashAvailable, required)',
 'const pixChange = required - cashChange;',
];
let fail=0;
for(const x of required){
 const ok=s.includes(x);
 console.log(`${ok?'OK':'ERRO'}: contrato ${x}`);
 if(!ok)fail++;
}
// Prova numérica com a função real (transpilação mínima dos imports @/).
const Module=require('module'),path=require('path'),ts=require('typescript');
const ROOT=process.cwd();
const origResolve=Module._resolveFilename;
Module._resolveFilename=function(req,...rest){if(req.startsWith('@/'))req=path.join(ROOT,req.slice(2));return origResolve.call(this,req,...rest);};
require.extensions['.ts']=function(m,filename){const out=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}});m._compile(out.outputText,filename);};
const {routeCashFlow}=require(path.join(ROOT,'lib/route-cash-flow.ts'));
const d=(id,charge,tendered)=>({id,status:'entregue',payment_method:'dinheiro',value:charge,change_for:tendered,drinks:'',payment_splits:[]});
const cases=[
 ['canonico 64/100 troco 36 inicial 36', [d('p1',64,100)],36,{plannedCashChange:36,plannedPixChange:0,expectedPhysicalReturn:100}],
 ['EN20 inicial 5 venda 50 recebido 100', [d('p2',50,100)],5,{plannedCashChange:5,plannedPixChange:45,expectedPhysicalReturn:100}],
 ['duas vendas inicial 5', [d('p4',50,100),d('p5',45,50)],5,{plannedCashChange:10,plannedPixChange:45,expectedPhysicalReturn:145}],
];
for(const [label,deliveries,initial,expected] of cases){
 const r=routeCashFlow(deliveries,initial);
 for(const [k,v] of Object.entries(expected)){
  const ok=Math.abs(r[k]-v)<0.001;
  console.log(`${ok?'OK':'ERRO'}: ${label} ${k}=${r[k]} (esperado ${v})`);
  if(!ok)fail++;
 }
}
if(fail)process.exit(1);
console.log('CENÁRIO CANÔNICO: pedido 64 + cliente 100 + troco 36 => retorno físico 100 representado pelo motor.');
