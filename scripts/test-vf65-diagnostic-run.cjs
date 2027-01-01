const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const js = ts.transpileModule(fs.readFileSync('lib/operation/diagnostic-run.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', js)(mod, mod.exports);
const { runDiagnostics, runDiagnosticCheck, summarizeDiagnostics, TERMINAL_STATES } = mod.exports;

const check = (id, run, timeoutMs = 40) => ({ id, label: id, timeoutMs, run });
const ok = async () => ({ state: 'ok', detail: 'certo' });
const hang = () => new Promise(() => {});
const collect = async (checks, controller = new AbortController(), hook) => {
  const seen = new Map();
  await runDiagnostics(checks, controller.signal, (id, result) => { seen.set(id, result); hook?.(id, result); });
  return seen;
};

(async () => {
  let all = await collect([check('a', ok), check('b', ok)]);
  assert.equal(summarizeDiagnostics([...all.values()]).title, 'Tudo o que foi verificado está em ordem', 'sucesso integral');

  all = await collect([check('a', async () => { throw new Error('x'); }), check('b', hang), check('c', () => { throw new Error('sync'); }), check('d', ok), check('e', async () => ({ state: 'unverified', detail: 'sem conexão' }))]);
  assert.deepEqual([...all.values()].map(r => r.state), ['failed', 'timeout', 'failed', 'ok', 'unverified'], 'falha, exceção e tempo limite não interrompem as demais');
  assert([...all.values()].every(r => TERMINAL_STATES.includes(r.state)), 'todo item termina');
  assert.equal(summarizeDiagnostics([...all.values()]).title, '2 itens requerem atenção');
  assert.equal(summarizeDiagnostics([{ state: 'ok' }, { state: 'timeout' }]).title, 'Verificação parcial', 'inconclusivo nunca certifica saúde');

  const controller = new AbortController();
  let aborted = false;
  all = await collect([check('a', ok), check('b', signal => new Promise(() => signal.addEventListener('abort', () => { aborted = true; })), 5000), check('c', ok)], controller, (id, r) => { if (id === 'b' && r.state === 'running') setTimeout(() => controller.abort(), 5); });
  assert.deepEqual([...all.values()].map(r => r.state), ['ok', 'cancelled', 'cancelled'], 'cancelamento preserva o que já terminou');
  assert.equal(aborted, true, 'a consulta em andamento recebe o cancelamento');

  const again = await runDiagnosticCheck(check('a', ok), new AbortController().signal);
  assert.equal(again.state, 'ok', 'nova tentativa individual');

  const ui = fs.readFileSync('components/diagnostics/DiagnosticRunner.tsx', 'utf8');
  assert(ui.includes('if (controllerRef.current) return'), 'toque repetido não abre segunda execução');
  assert(ui.includes('Tentar novamente') && ui.includes('Cancelar verificação'));
  assert(fs.readFileSync('app/mais/diagnostico/page.tsx', 'utf8').includes('<DiagnosticRunner'));
  console.log('VF65 DIAGNOSTIC RUN: sucesso, falha parcial, tempo limite, exceção, cancelamento e nova tentativa OK');
})().catch(error => { console.error(error); process.exit(1); });
