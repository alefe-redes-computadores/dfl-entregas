const fs=require('fs');
const checks=[
 ['lib/ifood-order-parser.ts',['IFOOD_HEADER_PATTERNS','editDistance','bestScore >= 0.84','header?.ifoodId||explicitIfoodId(line)']],
 ['lib/route-stops.ts',['`order_index` é a autoridade final','return [...activeStops, ...finishedStops]', 'group.pending.length === 0']],
 ['app/page.tsx',['readRememberedRouteId()','routeContext(routesDoDia','defaultOpen={index===0}']],
 ['components/home/RouteAccordion.tsx',['readAccordionFlag','rememberOpenRouteId','toggleRouteOpen']],
 ['lib/route-ui-storage.ts',['dfl-route-last-open-v2','dfl-active-operational-route-v1','localStorage.setItem','try {']],
 ['store/useAppStore.ts',['automaticIndex','nextRouteInsertionIndex(delivery.is_urgent?head:tail,Boolean(delivery.is_urgent))',"order_source: delivery.is_urgent ? 'manual' : delivery.order_source || 'smart'",'order_locked: delivery.order_locked === true && !delivery.is_urgent']],
 ['lib/ifood-parser-quality.ts',['assessIfoodParseQuality','ID iFood']]
];
let bad=0;
for(const [f,needles] of checks){if(!fs.existsSync(f)){console.error('AUSENTE',f);bad++;continue}const s=fs.readFileSync(f,'utf8');for(const n of needles)if(!s.includes(n)){console.error('FALHOU',f,n);bad++}}
if(bad)process.exit(1);
console.log('OK: contratos Operação/iFood/Rotas presentes');
