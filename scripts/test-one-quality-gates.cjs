'use strict';
/** Gates executáveis de qualidade (A03.1–A03.3). Q01 não deixa a dívida visual crescer em nenhuma tela;
 * Q03/Q05 protegem a jornada inteira e as capacidades da revisão de cadastros;
 * Q09 reprova tela nova sem cobertura; Q10 prova que os gates reprovam regressões plantadas; Q11 impede desligar a fiscalização. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const disk=file=>fs.readFileSync(path.join(root,file),'utf8');
const walk=dir=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):/\.tsx?$/.test(e.name)?[dir+'/'+e.name]:[]);
const tree=[...walk('app'),...walk('components')];

// Catracas: a dívida só pode cair e a fiscalização só pode crescer. Ao melhorar, atualize o número.
const SMALL_TEXT_CEILING=0,UNCERTIFIED_ROUTES_CEILING=33,SUITES_FLOOR=491;

function check(read,files){
  for(const [,weight] of read('tailwind.config.ts').match(/fontWeight:\s*\{[^}]*\}/)[0].matchAll(/'(\d{3})'/g))assert(Number(weight)<=700,'Q01: peso acima de 700 na configuração');
  const count=pattern=>files.reduce((n,f)=>n+(read(f).match(pattern)||[]).length,0);
  assert(count(/text-\[(?:[0-9]|10)px\]/g)<=SMALL_TEXT_CEILING,'Q01: texto abaixo de 11px aumentou');
  assert.doesNotMatch(read('app/globals.css'),/font-size:\s*(?:[0-9]|10)(?:\.\d+)?px/,'Q01: texto abaixo de 11px no estilo global');
  // R19: o topo das telas é a peça comum; nenhuma volta a montar o próprio botão de voltar.
  assert.equal(count(/<header[^>]*>\s*<button[^>]*?>\s*<(?:ChevronLeft|ArrowLeft)\b/g),0,'Q01: cabeçalho montado à mão em vez do PageHeader');
  // Seta de voltar desenhada fora do PageHeader só nas exceções: passo dentro da própria tela ou janela.
  const ARROW_OK=['app/mais/preferencias/page.tsx','components/customers/CustomerReceivables.tsx','components/deliveries/DeliveryFormDraftPanel.tsx'];
  assert.deepEqual(files.filter(file=>/<ArrowLeft\b/.test(read(file))&&!ARROW_OK.includes(file)),[],'Q01: seta de voltar fora do PageHeader');
  assert.equal(count(/window\.confirm\(/g),0,'Q01: confirmação nativa do navegador');
  for(const file of ['components/customers/DuplicateGuide.tsx','app/clientes/duplicados/page.tsx','components/home/BeforeOpening.tsx','components/intelligence/EntityOperationalMemory.tsx']){
    const source=read(file);
    assert.doesNotMatch(source,/\bfont-black\b|text-\[(?:[0-9]|10)px\]/,'Q01 '+file);
    assert.match(source,/components\/ui\/premium/,'Q01 componentes canônicos em '+file);
  }
  const guide=read('components/customers/DuplicateGuide.tsx'),page=read('app/clientes/duplicados/page.tsx');
  for(const state of ["'review' | 'preview' | 'done'",'Precisamos preservar um vínculo','Nenhum cadastro foi alterado','Tentar conferir de novo','Confirmar unificação','Revisar próximo cliente'])assert(guide.includes(state),'Q03 '+state);
  assert.doesNotMatch(guide,/confirmOperationalAction/,'Q03 sem confirmação empilhada');
  assert(read('scripts/test-r85-browser-lab.cjs').includes("capture('v05-concluido'"),'Q02 jornada renderizada no laboratório');
  for(const capability of ['r299-customer-duplicate-search','dismissGroups','undoIdentity','filteredUnverified','consolidateStrong','Histórico de unificações','candidates.slice(0, visibleCount)'])assert(page.includes(capability),'Q05 '+capability);
  for(const fact of ['Último pedido','Endereços','Histórico e vínculos','relationship_notes','Recomendado'])assert(guide.includes(fact),'Q04 contexto relacional: '+fact);
  // Q09: toda tela está inventariada; tela nova nasce com captura no laboratório.
  const coverage=JSON.parse(read('scripts/lib/quality-coverage.json')),lab=read('scripts/test-r85-browser-lab.cjs');
  for(const file of files.filter(f=>f.startsWith('app/')&&f.endsWith('/page.tsx'))){
    const route=file.slice(3,-'/page.tsx'.length)||'/';
    assert(coverage[route],'Q09: tela sem inventário de certificação: '+route);
    if(coverage[route]==='laboratorio')assert(["'",'"','`'].some(q=>[q,'?'].some(end=>lab.includes("'"+route+end)||lab.includes(q+route+end))),'Q09: o laboratório não abre '+route);
  }
  assert(Object.values(coverage).filter(v=>v!=='laboratorio').length<=UNCERTIFIED_ROUTES_CEILING,'Q09: tela nova precisa nascer com certificação visual');
  // Q11 e Q12: a fiscalização continua ligada e a sucessão continua apontada.
  const suites=(read('scripts/pre-apk.cjs').match(/'scripts\/[^']+\.cjs'/g)||[]);
  assert(suites.length>=SUITES_FLOOR,'Q11: suítes obrigatórias removidas');
  assert(suites.includes("'scripts/test-one-quality-gates.cjs'"),'Q11: gate fora da certificação');
  assert(read('.github/workflows/r85-entregas-hermetic-lab.yml').includes('node scripts/test-one-quality-gates.cjs'),'Q11: gate fora da CI');
  assert(read('.github/workflows/r85-entregas-hermetic-lab.yml').includes('node scripts/test-r85-browser-lab.cjs'),'Q11: laboratório visual fora da CI');
  assert(read('CLAUDE.md').includes('AGENTS.md'),'Q11: instruções do executor não apontam para a autoridade');
  for(const rule of ['Qualidade contínua','test-one-quality-gates','docs/ONE-CONTINUIDADE.md'])assert(read('AGENTS.md').includes(rule),'Q11/Q12: AGENTS.md sem '+rule);
}
check(disk,tree);

// Q10: cada regressão plantada precisa ser reprovada.
const mutate=(target,from,to)=>file=>file===target?disk(file).split(from).join(to):disk(file);
const planted=[
  ['negrito acima de 700',mutate('tailwind.config.ts',"black: '600'","black: '900'")],
  ['letra miúda nova',mutate('app/clientes/duplicados/page.tsx','text-xs','text-[9px]')],
  ['letra miúda no componente relacional',mutate('components/intelligence/EntityOperationalMemory.tsx','text-xs','text-[9px]')],
  ['cabeçalho próprio de volta',file=>file==='app/rotas/nova/page.tsx'?disk(file)+'<header className="x"><button type="button"><ChevronLeft size={24} /></button></header>':disk(file)],
  ['impedimento sumiu',mutate('components/customers/DuplicateGuide.tsx','Precisamos preservar um vínculo','Erro')],
  ['capacidade removida',mutate('app/clientes/duplicados/page.tsx','undoIdentity','semDesfazer')],
  ['contexto relacional removido',mutate('components/customers/DuplicateGuide.tsx','Último pedido','')],
  ['gate desligado',mutate('scripts/pre-apk.cjs',"'scripts/test-one-quality-gates.cjs',",'')],
  ['laboratório desligado',mutate('.github/workflows/r85-entregas-hermetic-lab.yml','test-r85-browser-lab','x')],
];
for(const [name,read] of planted)assert.throws(()=>check(read,tree),assert.AssertionError,'Q10: o gate não detectou: '+name);
assert.throws(()=>check(file=>file==='app/tela-nova/page.tsx'?'':disk(file),[...tree,'app/tela-nova/page.tsx']),/Q09/,'Q10: tela nova passou despercebida');
console.log('GATES DE QUALIDADE: PASS ('+(planted.length+1)+' regressões plantadas detectadas)');
