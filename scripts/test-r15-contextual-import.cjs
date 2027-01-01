/** CI-R15-08: importar complementa; nunca sobrescreve, nunca acusa o que já está preenchido. */
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const c=load(path.join(root,'lib/operation/contextualImport.ts'));
const market=load(path.join(root,'lib/operation/marketplace-text-parser.ts'));
const inbox={...load(path.join(root,'lib/delivery-inbox.ts')),...load(path.join(root,'lib/operation/inboxEnrichment.ts'))};
let n=0;const ok=(v,m)=>{assert.ok(v,m);n++;};const eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};

// O caso do proprietário: 99Food preenchido à mão, importação só do endereço.
const form={orderId:'8291',customerName:'João da Silva',phone:'(34) 99999-0000',value:'65,00'};
const only=market.parseMarketplaceOrders('food99','Rua das Flores, 125 - Bairro Centro');
ok(only.length===1&&only[0].address,'o leitor entende um texto só com o endereço');
const plan=c.consolidateImport({current:form,incoming:c.incomingFromOrder('food99',only[0])});
eq(plan.added.map(i=>i.key),['address'],'só o endereço entra');
eq(plan.preserved.length,4,'quatro informações preservadas');
eq(plan.conflicts,[],'sem divergência');
eq(c.consolidatedPending(only[0],{...form,...plan.write},'food99','delivery').filter(f=>f!=='forma de pagamento'),[],'nenhuma falsa pendência');

// Divergência: preserva e expõe.
const d=c.consolidateImport({current:{value:'65,00',customerName:'João'},incoming:{value:'70,00',customerName:'JOÃO'}});
eq(d.write,{},'nada é trocado em silêncio');eq(d.conflicts.map(i=>i.key),['value'],'divergência real; caixa e acento não divergem');
ok(c.sameImportValue('phone','+55 34 99999-0000','(34) 99999-0000'),'mesmo telefone com DDI');
// Campo ausente no texto não apaga o que existe (cupom, taxa, pagamento).
const keep=c.consolidateImport({current:{subsidy:'10,00',deliveryFee:'5,00',payment:'pix pago'},incoming:{address:'Rua A, 1'},previous:{payment:'pix pago'}});
eq(keep.clear,[],'importação complementar não limpa nada');eq(keep.preserved.length,3,'preserva cupom, taxa e pagamento');
// Correção do próprio texto continua valendo, só para o que veio dele.
ok(c.isTextRevision('Maria Souza\nRua A, 10','Maria Souza\nRua A, 100'),'mesmo texto corrigido');
ok(!c.isTextRevision('Maria Souza\n#8291','Rua das Palmeiras, 40 - Centro'),'texto complementar');
const rev=c.consolidateImport({current:{address:'Rua A, 10',value:'30,00'},incoming:{address:'Rua A, 100'},previous:{address:'Rua A, 10'},revision:true});
eq(rev.write,{address:'Rua A, 100'},'corrige a própria leitura');eq(rev.clear,[],'o digitado fica');

// Caixa de Entrada: complemento do mesmo pedido enriquece o rascunho.
const mk=(text,source)=>inbox.createInboxDraft(market.parseMarketplaceOrders(source,text)[0],text,'2026-12-28',[],0,source);
const first=mk('Pedido: K-1234\nCliente: Maria\nTotal: R$ 42,00','keeta');
const second=mk('Pedido: K-1234\nRua B, 20 - Centro','keeta');
const merged=inbox.enrichInboxDrafts([second],[first]);
eq([merged.enriched,merged.rest.length,merged.drafts.length],[1,0,1],'completa em vez de ignorar ou duplicar');
ok(merged.drafts[0].parsed.customerName==='Maria'&&/Rua B/.test(merged.drafts[0].parsed.address),'preserva e acrescenta');
const third=inbox.enrichInboxDrafts([mk('Pedido: K-1234\nCliente: Pedro','keeta')],merged.drafts);
ok(third.diverged===1&&third.drafts[0].parsed.customerName==='Maria'&&third.drafts[0].importConflicts.length===1&&third.drafts[0].status==='review','divergência espera decisão');
const used=inbox.resolveInboxConflict(third.drafts[0],third.drafts[0].importConflicts[0],true);
ok(used.parsed.customerName==='Pedro'&&!used.importConflicts.length,'o operador decide');
const reread=inbox.reinterpretInboxDraft(third.drafts[0],mk('Pedido: K-1234\nCliente: Maria\nRua B, 20 - Centro','keeta'));
ok(reread.importConflicts.length===1&&reread.status==='review','trocar a origem não apaga a divergência pendente');
eq(inbox.enrichInboxDrafts([first],[first]).rest.length,1,'reimportação idêntica segue para a proteção de repetido');

// Contrato para leitores e formulários atuais e futuros: quem lê pedido em formulário consolida.
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const callers=['app','components'].flatMap(dir=>walk(path.join(root,dir))).filter(f=>/\.tsx?$/.test(f))
  .filter(f=>/\bparse(Marketplace(Orders|Text)|UniversalOrders|IfoodOrdersText|KeetaOrdersText)\(/.test(fs.readFileSync(f,'utf8')));
ok(callers.length>=3,'entradas de importação inventariadas');
for(const file of callers){const src=fs.readFileSync(file,'utf8');
  ok(/consolidateImport|enrichInboxDrafts/.test(src),path.relative(root,file)+' precisa consolidar pelo contextualImport');}
console.log(`R15 importação contextual: ${n} verificações OK.`);
