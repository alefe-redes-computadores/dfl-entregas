#!/usr/bin/env node
'use strict';
/** Contrato estático do bloco de regras HML do Entregas, mesclado nas regras HML do Site (dfl-finance).
 * A auditoria interativa (23/12/2026) exige escrita pelas contas de teste; continuam obrigatórios: deny-by-default,
 * somente administradores HML do Site (revogáveis em hml_admins), lista fechada de coleções e nada de produção. */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
const t = fs.readFileSync(path.join(__dirname, '..', 'security', 'firestore.hml-entregas.candidate.rules'), 'utf8');
const code = t.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(!/if\s+true/.test(code) && !/request\.auth\.token|request\.auth\s*!=/.test(code), 'sem acesso aberto nem regra própria de identidade');
ok(/allow read, write: if isAdmin\(\)\s*&& !exists\(\/databases\/\$\(database\)\/documents\/hml_revoked_uids\/\$\(request\.auth\.uid\)\)\s*&& colecao in \[/.test(code) && (code.match(/allow /g) || []).length === 1, 'única permissão = administrador HML do Site, UID não revogado, coleção listada');
ok(!/match \/\{document=\*\*\}|rules_version|service cloud/.test(code), 'é um bloco a mesclar, não um arquivo publicável sozinho');
ok(!/tracking_|staff_|integration_messaging|dfl_financial|hml_admins|'Pedidos'|'settings'/.test(code), 'acompanhamento, equipe, finanças, liberações e coleções do Site fora do bloco');
ok(!/zIfbMxD1SQNvtlX9y6YUsEz2TXC3/.test(t), 'UID de produção ausente');
ok(/nunca publicar sozinho/.test(t) && /MESCLAR/.test(t), 'avisos de mesclagem');
ok(!/dfl-painel|da-familia-lanches/.test(code), 'sem referência a projetos produtivos');
console.log(`test-hml-entregas-rules: ${n} verificações ok.`);
