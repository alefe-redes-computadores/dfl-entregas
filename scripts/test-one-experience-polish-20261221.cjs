// Regressão ONE (21/12/2026): imagens e telas auxiliares — sem ruído zerado, sem jargão, sem capitalização errada.
const assert=require('node:assert/strict');const fs=require('node:fs');let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const r=f=>fs.readFileSync(f,'utf8');
const card=r('lib/route-share-card.ts');
ok(/'pedido já pago' : 'pedidos já pagos'/.test(card)&&/countLabel\(pendingCodes,'código iFood','códigos iFood'\)/.test(card),'checklist: singular/plural');
ok(/pendingCodes > 0 \?/.test(card)&&/drinkUnits \?/.test(card),'checklist: não exibe "0 códigos" nem "0 bebidas"');
ok(/Nada a cobrar na entrega/.test(card)&&!/\$\{cardOrders\.length\} maquininha`/.test(card),'checklist: sem contadores zerados');
const d=r('app/despesas/page.tsx');ok(!/capitalize/.test(d)&&(d.match(/first-letter:uppercase/g)||[]).length===2,'despesas: "de" não vira "De"');
ok(!/Motoboys ativos/.test(d),'despesas: rótulo sem truncamento');
const ret=r('app/entregas/retornos/page.tsx');ok(!/R72/.test(ret)&&/pending\.length>0&&<section/.test(ret),'retornos: sem código interno e sem alerta com zero');
const pref=r('app/mais/preferencias/page.tsx');ok(pref.includes('aria-label="Categorias de preferências"')&&pref.includes('Todas as preferências')&&!/overflow-x-auto/.test(pref),'preferências: categorias em lista, sem abas cortadas');
const eq=r('app/equipe/page.tsx');ok(!/continuam em homologação/.test(eq),'equipe: sem jargão de homologação');
const m=r('app/mais/mensageria/page.tsx');ok(!/ponte logística|Falhas da ponte/.test(m),'mensageria: sem jargão "ponte"');
ok(/<PageHeader title="Retornos à loja"/.test(ret)&&/Tudo em dia/.test(ret),'retornos: cabeçalho compartilhado e estado vazio único');
// Norma ONE: nenhum identificador técnico (R72, Gate N, EN01...) em texto visível das telas.
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+'/'+e.name):/\.tsx$/.test(e.name)?[d+'/'+e.name]:[]);
const leaks=[];for(const f of [...walk('app'),...walk('components')]){fs.readFileSync(f,'utf8').split('\n').forEach((l,i)=>{if(/^\s*(\/\/|\*|\/\*)/.test(l)||/console\.|import |data-[a-z-]+=|\bid=|aria-labelledby|htmlFor|key=/.test(l))return;if(/>[^<>{}]*\b(R\d{2,3}|EN\d{2}|UX\d{2}|BM\d{2}|DV\d{2}|Gate [A-Z0-9])\b[^<>{}]*</.test(l)||/(aria-label|title|placeholder|label|subtitle)="[^"]*\b(R\d{2,3}|EN\d{2}|UX\d{2}|Gate [A-Z0-9])\b/.test(l))leaks.push(f+':'+(i+1));});}
ok(leaks.length===0,'interface sem identificadores técnicos: '+leaks.join(', '));
const dup=r('app/clientes/duplicados/page.tsx');ok(/nothingToReview&&<div role="status"/.test(dup)&&/\{!nothingToReview&&showAll&&<>/.test(dup)&&/candidates\.length>0&&<details/.test(dup),'duplicados: estado vazio único, sem acordeões e contadores zerados');
const ci=r('app/clientes/inteligencia/page.tsx');ok(/<PageHeader eyebrow="Relacionamento com clientes"/.test(ci)&&!/pedido\(s\)|tentativa\(s\)/.test(ci),'inteligência de clientes: cabeçalho compartilhado e plural humano');
ok(/receivableTotal = sum\(charges\)/.test(card)&&/não é confirmação de recebimento/.test(card)&&!/\.\.\.chargeable, \.\.\.pendingPix/.test(card),'rota: total a receber é previsão, sem somar Pix duas vezes');
ok(/names\.length > 1 \? `/.test(card)&&/PEDIDOS/.test(card),'rota: parada com vários pedidos não esconde clientes');
ok(!/cobrança\(s\)/.test(card),'rota: plural humano');
{const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):/\.tsx?$/.test(e.name)?[path.join(d,e.name)]:[]);
const bad=['app','components','lib'].flatMap(walk).flatMap(f=>fs.readFileSync(f,'utf8').split('\n').flatMap((line,n)=>/[a-zà-ú]{3,}\((s|es|ões|ns|is)\)(?=[ '"`<{·:]|[.!](?![a-z])|$)/.test(line)?[f+':'+(n+1)]:[]));
a.deepEqual(bad,[],'contadores usam singular e plural reais, nunca "(s)"');}
{const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):/\.tsx?$/.test(e.name)?[path.join(d,e.name)]:[]);
const fixed=/(\$?\{[\w.?]+\}) (pedidos|paradas|rotas|entregas|clientes|produtos|itens|registros|compras|cadastros|avisos)\b/;
const bad=['app','components','lib'].flatMap(walk).flatMap(f=>fs.readFileSync(f,'utf8').split('\n').flatMap((line,n)=>{const m=line.match(fixed);return m&&!/===\s?1|>\s?1|length>1/.test(line)&&!/staffProjection|estoque\/relatorios/.test(f)?[f+':'+(n+1)+' '+m[0]]:[]}));
a.deepEqual(bad,[],'contagem seguida de substantivo concorda em número');}
{const fs=require('node:fs'),a=require('node:assert/strict');const card=fs.readFileSync('lib/route-share-card.ts','utf8');
a.match(card,/Receber R\$ \$\{money[\s\S]*Troco R\$/,'a imagem leva o troco da parada, como o texto');
a.ok(!card.includes("'PENDENTE'")&&card.includes('ID do pedido pendente'),'ID iFood ausente em linguagem humana');}
console.log('test-one-experience-polish: '+n+' verificações ok.');
{const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):/\.tsx?$/.test(e.name)?[path.join(d,e.name)]:[]);
// Valor exibido leva separador de milhar (lib/format-money). toFixed fica só em rascunho de campo, leitura de texto e medida.
const shown=/R\$ ?\$\{[^}]*toFixed\(2\)|`R\$ \$\{[^`]*\.toFixed\(2\)/;
const bad=['app','components','lib'].flatMap(walk).flatMap(f=>fs.readFileSync(f,'utf8').split('\n').flatMap((line,n)=>shown.test(line)?[f+':'+(n+1)]:[]));
a.deepEqual(bad,[],'valor em reais exibido sem separador de milhar');
console.log('test-one-experience-polish: valores exibidos com milhar.');}
