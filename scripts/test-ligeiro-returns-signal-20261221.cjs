// Inteligência operacional: sinal contextual de Retornos pendentes (determinístico, sem I/O, sem escrita).
const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const load=p=>{const m={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m,m.exports,n=>{if(n==='@/lib/operation/contextual-signals')return sig.exports;throw Error(n)});return m;};
const sig=load('lib/operation/contextual-signals.ts');const prio=load('lib/operation/assistant-signal-priority.ts').exports;
const base={dateKey:'2026-12-21',montando:2,rua:1,prontas:1};
ok(!sig.exports.routeContextSignals(base).some(s=>/Retornos/.test(s.title)),'sem retornos: nenhum sinal (silêncio)');
ok(!sig.exports.routeContextSignals({...base,retornos:0}).some(s=>/Retornos/.test(s.title)),'zero retornos não vira alerta');
const one=sig.exports.routeContextSignals({...base,retornos:1}).find(s=>/Retornos/.test(s.title));
ok(one&&/1 pedido voltou/.test(one.message)&&/aguarda nova tentativa/.test(one.message),'singular');
const many=sig.exports.routeContextSignals({...base,retornos:3}).find(s=>/Retornos/.test(s.title));
ok(/3 pedidos voltaram/.test(many.message)&&/aguardam/.test(many.message),'plural');
ok(/Nada foi cobrado nem baixado/.test(many.message),'preserva distinção: sem cobrança/baixa');
ok(many.tone==='amber'&&many.target==='retornos','alerta somente com pendência');
const chosen=prio.chooseContextualSignal(sig.exports.routeContextSignals({...base,retornos:2}),new Set());
ok(chosen.target==='retornos','retorno pendente tem prioridade sobre montagem/rotas prontas');
const page=fs.readFileSync('app/rotas/page.tsx','utf8');
ok(/isAwaitingRedelivery/.test(page)&&/router\.push\(withCurrentOperationalReturnTo\('\/entregas\/retornos',true\)\)/.test(page),'rotas navega para a fila existente, sem nova arquitetura');
console.log('test-ligeiro-returns-signal: '+n+' verificações ok.');
