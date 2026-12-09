#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const path='components/home/OperationalCommandCenter.tsx';const s=fs.readFileSync(path,'utf8');
const ast=ts.createSourceFile(path,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
assert.equal(ast.parseDiagnostics.length,0,'JSX sem erros de parse');
for(const needle of [
  'data-dfl-action-title className="break-words', 'data-dfl-action-description className="mt-0.5 break-words', 'aria-label={`${item.label}: ${item.count} pendência',
  'focus-visible:outline-amber-400','min-h-14','tabular-nums',
  'siteInboxProjection(allDeliveries)', 'siteInbox.rows.length === 1',
  'isCancelledSiteDelivery(delivery)','classifyHomeExceptions(',
  'routeIfoodCodeProgress(', 'buildPendingMotoboySettlements(',
  'deliveryActionHref(firstMissingIfoodCode)',
  'showAllActions ? visibleActionRows : visibleActionRows.slice(0, 2)',
])assert.ok(s.includes(needle),'Contrato ausente: '+needle);
const actionTexts=ast.getText().match(/<p data-dfl-action-(?:title|description) className="([^"]+)"/g)||[];
assert.equal(actionTexts.length,2,'Título e descrição possuem projeções próprias');
assert.ok(actionTexts.every(x=>!/(?:truncate|line-clamp|overflow-hidden|text-ellipsis|whitespace-nowrap)/.test(x)),'Informação operacional completa, sem truncar');
assert.ok(!s.includes('onSnapshot('),'Sem listener Firestore novo');
assert.ok(!s.includes('setInterval('),'Sem polling novo');
const pre=fs.readFileSync('scripts/pre-apk.cjs','utf8');
assert.ok(pre.includes("'scripts/test-r126-e9-home-actions.cjs'"));
const all=[...pre.matchAll(/'scripts\/[^']+\.cjs'/g)].map(x=>x[0]);
assert.equal(new Set(all).size,all.length,'Nenhum gate repetido');
console.log('R126 E9 HOME PREMIUM — contratos históricos e legibilidade integral aprovados');
