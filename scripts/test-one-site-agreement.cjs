'use strict';
// L28: só fatos tipados e vigentes; sem envelope, silêncio.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const m={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..','lib/integration/site-order.ts'),'utf8').split('/**\n * L28')[1].replace(/^/,'/**\n * L28'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);
const {parseSiteAgreement:parse,agreementLine:line}=m.exports;
const now=Date.parse('2026-12-25T23:00:00Z');
const agreement={version:1,expiresAt:'2026-12-26T01:00:00Z',facts:[{type:'without',item:'cebola'},{type:'dropoff',place:'portaria'},{type:'window',from:'20:00',to:'20:30'},{type:'without',item:'tomate'}]};
assert.equal(line({site_agreement:parse(agreement)},now),'sem cebola · entregar na portaria · prefere 20:00–20:30 (não confirmado) · sem tomate','nenhum fato válido é descartado; horário é preferência');
assert.equal(parse({...agreement,facts:Array.from({length:40},()=>({type:'without',item:'cebola'}))}).facts.length,20,'envelope abusivo é contido');
assert.equal(line({site_agreement:parse(agreement),delivery_attempts:[{}]},now),'sem cebola · entregar na portaria · sem tomate','tentativa frustrada derruba a janela');
assert.equal(line({site_agreement:parse(agreement),completed:true},now),null);
assert.equal(line({site_agreement:parse(agreement)},Date.parse('2026-12-26T02:00:00Z')),null,'vencido');
assert.equal(line({},now),null);
for(const bad of [null,{version:2,expiresAt:agreement.expiresAt,facts:agreement.facts},{version:1,expiresAt:'amanhã',facts:agreement.facts},{version:1,expiresAt:agreement.expiresAt,facts:[{type:'note',text:'livre'},{type:'without',item:'<script>'},{type:'dropoff',place:'toString'}]}])
  assert.equal(parse(bad),undefined);
console.log('PASS test-one-site-agreement');
