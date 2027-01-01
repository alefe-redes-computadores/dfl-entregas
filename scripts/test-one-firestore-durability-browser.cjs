#!/usr/bin/env node
/* A fila de escrita do Firestore sobrevive ao encerramento abrupto do app?
 * Chromium com perfil em disco, gravação sem rede, SIGKILL no processo, reabertura e reconexão.
 * Exige o emulador: firebase emulators:exec --only firestore --project demo-dfl-durability
 * --config firebase.r36-emulator.json 'node scripts/test-one-firestore-durability-browser.cjs' */
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { spawn } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const PROJECT = 'demo-dfl-durability', HOST = process.env.FIRESTORE_EMULATOR_HOST;
assert(HOST && /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(HOST), 'somente emulador local');
const root = path.resolve(__dirname, '..');
const sdk = file => fs.readFileSync(path.join(root, 'node_modules/firebase', file), 'utf8')
  .replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[^"']+\/firebase-app\.js/g, '/firebase-app.js');
const PAGE = `<!doctype html><script type="module">
import { initializeApp } from '/firebase-app.js';
import * as F from '/firebase-firestore.js';
const db = F.initializeFirestore(initializeApp({ projectId: '${PROJECT}', apiKey: 'demo' }), { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
F.connectFirestoreEmulator(db, '${HOST.split(':')[0]}', ${HOST.split(':').pop()});
const ref = id => F.doc(db, 'durability', id);
const pending = ms => Promise.race([F.waitForPendingWrites(db).then(() => false), new Promise(r => setTimeout(() => r(true), ms))]);
window.lab = {
  offline: () => F.disableNetwork(db), online: () => F.enableNetwork(db),
  single: id => { void F.setDoc(ref(id), { id, value: 1 }); },
  batch: id => { const b = F.writeBatch(db); b.set(ref(id + '-a'), { id, part: 'a' }); b.set(ref(id + '-b'), { id, part: 'b' }); void b.commit(); },
  cached: async id => { try { const s = await F.getDocFromCache(ref(id)); return { exists: s.exists(), pending: s.metadata.hasPendingWrites }; } catch { return { exists: false, pending: false }; } },
  pending, settle: () => F.waitForPendingWrites(db),
};
</script>`;

const server = http.createServer((req, res) => {
  const js = req.url === '/firebase-app.js' || req.url === '/firebase-firestore.js';
  res.writeHead(200, { 'content-type': js ? 'text/javascript' : 'text/html' });
  res.end(js ? sdk(req.url.slice(1)) : PAGE);
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(profile, port) {
  fs.rmSync(path.join(profile, 'DevToolsActivePort'), { force: true });
  const child = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { detached: true, stdio: 'ignore' });
  const marker = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 300 && !fs.existsSync(marker); i++) await sleep(100);
  await sleep(200);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + fs.readFileSync(marker, 'utf8').split('\n')[0]);
  const page = browser.contexts()[0].pages()[0] || await browser.contexts()[0].newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => !!window.lab);
  const exited = new Promise(r => child.once('exit', r));
  return { page, kill: async () => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} await exited; await sleep(300); } };
}
const onServer = async id => {
  const r = await fetch(`http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents/durability/${id}`, { headers: { authorization: 'Bearer owner' } });
  return r.status === 200;
};

(async () => {
  // Regras abertas só neste projeto de laboratório, dentro do emulador.
  const rules = await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'lab.rules', content: "rules_version='2';service cloud.firestore{match /databases/{d}/documents{match /{p=**}{allow read,write:if true;}}}" }] } }) });
  assert.equal(rules.status, 200, 'regras do laboratório');
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port, results = [];
  try {
    for (const kind of ['single', 'batch']) for (const delay of [0, 25, 100, 500]) {
      const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'one-durability-')), id = `${kind}-${delay}-${Date.now()}`;
      const ids = kind === 'batch' ? [id + '-a', id + '-b'] : [id];
      let app = await open(profile, port);
      await app.page.evaluate(async () => { await window.lab.offline(); });
      await app.page.evaluate(([k, i]) => window.lab[k](i), [kind, id]);
      await sleep(delay);
      await app.kill();
      for (const i of ids) assert.equal(await onServer(i), false, 'nada chegou ao servidor sem rede');

      app = await open(profile, port);
      await app.page.evaluate(() => window.lab.offline());
      const cached = [];
      for (const i of ids) cached.push(await app.page.evaluate(x => window.lab.cached(x), i));
      const kept = cached.filter(c => c.exists).length;
      const flagged = await app.page.evaluate(() => window.lab.pending(1500));
      await app.page.evaluate(() => window.lab.online());
      await app.page.evaluate(() => window.lab.settle());
      let arrived = 0; for (const i of ids) if (await onServer(i)) arrived++;
      await app.kill();
      fs.rmSync(profile, { recursive: true, force: true });
      results.push({ kind, delay, kept, arrived, of: ids.length, flagged });
      console.log(JSON.stringify(results.at(-1)));
      assert(kept === 0 || kept === ids.length, 'lote nunca fica pela metade no aparelho');
      assert.equal(arrived, kept, 'o que ficou no aparelho chega ao servidor, e nada além');
      assert.equal(flagged, kept > 0, 'waitForPendingWrites acusa a fila herdada da sessão anterior');
      if (delay >= 100) assert.equal(kept, ids.length, `gravação de ${delay} ms atrás sobrevive ao encerramento`);
    }
    console.log('ONE firestore durability PASS');
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
