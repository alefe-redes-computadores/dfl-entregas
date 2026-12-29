#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
let checked=0;
function ok(condition,why){assert.ok(condition,'R59: '+why);checked++;}
const read=f=>{const code=fs.readFileSync(f,'utf8');const tree=ts.createSourceFile(f,code,ts.ScriptTarget.Latest,true,f.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);ok(tree.parseDiagnostics.length===0,'parse '+f);return code;};
const page=read('app/estoque/contagem/page.tsx');
const helper=read('lib/operation/stockCountDraft.ts');
const reports=read('app/estoque/relatorios/page.tsx');
const prices=read('app/estoque/precos/page.tsx');
const duplicates=read('app/clientes/duplicados/page.tsx');
const pre=read('scripts/pre-apk.cjs');
for(const marker of ['reviewStockCountDraft(products,values,baseline)', 'if(latest.conflicts.length)', 'if(latest.changed.length>200)', 'stockCountDraftState(p.current_quantity,values[p.id],baseline[p.id]).display','expected_quantity:draft.expectedQuantity','if(savingRef.current||useAppStore.getState().user?.uid!==uid)return','savingRef.current=false','disabled={busy||conflicts.length>0||invalid.length>0||(!changed.length&&!reviewedCount)}','reviewAck!==reviewSignature','reason:reasons[p.id].trim()'])ok(page.includes(marker),'stock count screen '+marker);
for(const marker of ['const validReference =','const touched = !untyped && (!valid || quantity !== reference);', 'changed: valid && touched && quantity !== current','conflict: touched && (!validReference || current !== reference)','expectedQuantity = touched ? reference : current','display: touched ? raw! : current < 0 ? \'\' : String(current)'])ok(helper.includes(marker),'draft helper '+marker);
ok(!page.includes('parseStockQuantityInput(values[p.id]??String(p.current_quantity))!==p.current_quantity'),'no fake stock edits caused by remote sync');
for(const marker of ['const start = useMemo(() => asOf - days * DAY, [asOf, days]);','const stockTotal = useMemo(() => stockValueLabel(products, money), [products]);','analytics.ranking.slice(0, visibleCount)','displayedRanking.map(','setVisibleCount((count) => count + 40)'])ok(reports.includes(marker),'reports '+marker);
// Compact cards now use twelve rows per page, with the same progressive access to all results.
for(const marker of ['filtered.slice(0,visibleCount).map','[visibleCount,setVisibleCount]=useState(12)','setVisibleCount(v=>v+12)','filtered.length>visibleCount','setFilter(next);setVisibleCount(12)','const filtered=useMemo(()=>select(filter),[select,filter])','normalizedCostDisplay(i.product,i.latest).label'])ok(prices.includes(marker),'prices '+marker);
const guideSource=read('components/customers/DuplicateGuide.tsx');
for(const marker of ['const running = useRef(false)','if (running.current || !eligible.length) return;','running.current = false'])ok(guideSource.includes(marker),'guia sem envio duplo '+marker);
for(const marker of ['const mergeInFlight = useRef(false)','candidates.slice(0, visibleCount).map','setVisibleCount((count) => count + 30)'])ok(duplicates.includes(marker),'duplicates '+marker);
const suites=[...pre.matchAll(/^  '(scripts\/[^']+\.cjs)'/gm)].map(x=>x[1]);
ok(suites.length>=200, '200+ suites');ok(new Set(suites).size===suites.length,'unique suites');
for(const script of suites)ok(fs.existsSync(script),'existing suite '+script);
for(const name of ['scripts/verify-v111-r59-stock-session.cjs','scripts/test-v111-r59-stock-session.cjs'])ok(suites.includes(name),'new suite '+name);
ok(fs.readFileSync('security/firestore.v111-r23-owner-only.rules','utf8').includes('if superadmin();'),'owner-only unchanged');
console.log(`R59 STOCK SESSION: ${checked} verificações aprovadas; ${suites.length} suítes preservadas`);
