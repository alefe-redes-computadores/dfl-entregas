// Erros crus do Firebase viram frase em português; textos do app não mudam.
const fs=require('fs'),assert=require('assert'),ts=require('typescript');
const out=ts.transpileModule(fs.readFileSync('lib/operational-toast.ts','utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
const m={exports:{}};new Function('require','module','exports',out)(()=>({Capacitor:{},Haptics:{},NotificationType:{},toast:{success(){}}}),m,m.exports);
const h=m.exports.humanFeedback;
assert.strictEqual(h('Missing or insufficient permissions.'),'Esta conta não tem permissão para essa ação.');
assert.strictEqual(h('Failed to get document because the client is offline.'),'Sem conexão com o servidor. Confira a internet e tente de novo.');
assert.strictEqual(h('Firebase: Error (auth/internal-error).'),'Não foi possível concluir. Tente de novo.');
assert.strictEqual(h('Rota criada e pronta para receber entregas.'),'Rota criada e pronta para receber entregas.');
console.log('avisos sem erro cru: OK');
