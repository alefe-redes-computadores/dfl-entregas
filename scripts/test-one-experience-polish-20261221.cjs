// Regressão ONE (21/12/2026): imagens e telas auxiliares — sem ruído zerado, sem jargão, sem capitalização errada.
const assert=require('node:assert/strict');const fs=require('node:fs');let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const r=f=>fs.readFileSync(f,'utf8');
const card=r('lib/route-share-card.ts');
ok(/pago' : 'pagos'/.test(card)&&/código' : 'códigos'/.test(card),'checklist: singular/plural');
ok(/if \(pendingCodes > 0\) summaryStats\.push/.test(card)&&!/\$\{pendingCodes\} códigos`, 675/.test(card),'checklist: não exibe "0 códigos"');
ok(/Nada a cobrar na entrega/.test(card)&&!/\$\{cardOrders\.length\} maquininha`/.test(card),'checklist: sem contadores zerados');
const d=r('app/despesas/page.tsx');ok(!/capitalize/.test(d)&&(d.match(/first-letter:uppercase/g)||[]).length===2,'despesas: "de" não vira "De"');
ok(!/Motoboys ativos/.test(d),'despesas: rótulo sem truncamento');
const ret=r('app/entregas/retornos/page.tsx');ok(!/R72/.test(ret)&&/pending\.length>0&&<section/.test(ret),'retornos: sem código interno e sem alerta com zero');
const pref=r('app/mais/preferencias/page.tsx');ok(/overflow-x-auto/.test(pref.slice(pref.indexOf('Categorias de preferências'),pref.indexOf('Categorias de preferências')+200)),'preferências: categorias em linha única');
const eq=r('app/equipe/page.tsx');ok(!/continuam em homologação/.test(eq),'equipe: sem jargão de homologação');
const m=r('app/mais/mensageria/page.tsx');ok(!/ponte logística|Falhas da ponte/.test(m),'mensageria: sem jargão "ponte"');
console.log('test-one-experience-polish: '+n+' verificações ok.');
