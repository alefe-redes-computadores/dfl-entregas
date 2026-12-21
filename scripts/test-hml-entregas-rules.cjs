#!/usr/bin/env node
'use strict';
/** Contrato estático das regras candidatas HML do Entregas: deny-by-default, sem UID produtivo, sem acesso aberto,
 * placeholders obrigatórios (impede publicar sem o dono definir as contas de teste). */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
const t = fs.readFileSync(path.join(__dirname, '..', 'security', 'firestore.hml-entregas.candidate.rules'), 'utf8');
const code = t.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(!/if\s+true/.test(code) && !/request\.auth\s*!=\s*null\s*;/.test(code), 'sem acesso aberto');
ok(/allow read: if hmlTester\(\) && resource\.data\.hmlSynthetic == true;/.test(code) && (code.match(/allow /g) || []).length === 1, 'única permissão = leitura de documento sintético por tester');
ok(!/allow [^;]*\bwrite\b/.test(code) && !/allow [^;]*\b(create|update|delete)\b/.test(code), 'testers nunca escrevem direto');
ok(!/zIfbMxD1SQNvtlX9y6YUsEz2TXC3/.test(t), 'UID de produção ausente');
ok((code.match(/REPLACE_WITH_HML_[A-Z_]+_UID/g) || []).length === 1, 'placeholder único da allowlist de testers');
ok(/NAO PUBLICAR/.test(t) && /MESCLADO/.test(t), 'avisos de não publicar / mesclar');
ok(!/dfl-painel|da-familia-lanches/.test(code), 'sem referência a projetos produtivos');
console.log(`test-hml-entregas-rules: ${n} verificações ok.`);
