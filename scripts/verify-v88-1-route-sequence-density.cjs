const fs=require('node:fs');
// GOLD ROTA 01/02 (25/12/2026): a lista repetida dentro do cartão saiu; a sequência vive na tela própria.
const source=fs.readFileSync('components/home/RouteAccordion.tsx','utf8');
const sheet=fs.readFileSync('components/routes/RouteSequenceSheet.tsx','utf8');
const ok=(value,label)=>{if(!value)throw new Error(`V88.1: ${label}`);console.log('OK:',label)};
ok(source.includes("!isVirtualRoute && !isCompleted && sortedDeliveries.length>0 && route.status==='aberta' && <RouteToolsPanel"),'sequência acompanha o card e some em rota encerrada');
ok(!source.includes('routePreviewStops.slice('),'o cartão não repete a lista de paradas nas ferramentas');
ok([sheet,fs.readFileSync('components/routes/RouteSequenceLine.tsx','utf8')].every(file=>!/<li[\s\S]{0,1500}?text-(?:lg|xl|2xl)\b/.test(file)),'linhas da sequência usam densidade compacta');
console.log('\nV88.1 SEQUÊNCIA COMPACTA: CONTRATOS OK');
