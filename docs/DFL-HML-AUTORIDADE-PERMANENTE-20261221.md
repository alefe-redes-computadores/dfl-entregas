# HML — autoridade permanente de identidades de teste

Sem segredos, UIDs ou tokens neste documento.

## Contrato (código)
- Única decisão: `hmlAccess()` em `lib/tracking/hml/policy.ts`. Usada por (1) `POST /api/internal/hml-tracking` (Centro, via `authorizedOwner`), (2) `POST /api/internal/hml-access` (consulta do `AuthGuard`). Interface nunca decide sozinha.
- Autoriza somente se: `DFL_HML_TRACKING_ENABLED=1` + `DFL_TRACKING_TENANT_ID=DFL_HML_A` + `DFL_TRACKING_HML_OWNER_OPT_IN=1` + projeto do navegador e credencial do servidor = `dfl-finance` + nenhuma variável de envio real/Supabase ativa + UID na allowlist e fora da revogação.
- Papel `hml_tester` (mínimo): vê o Centro HML, a identificação do ambiente/candidata/tenant e opera cenários fictícios. **Não** é superadministrador, **não** inicializa o app operacional (`initData` segue exclusivo do superadministrador), **não** recebe nenhum privilégio de produção. Em produção (sem flag) a API de acesso responde 404 e o build nem consulta.

## Variáveis (nomes reais conferidos no código)
| Variável | Função |
|---|---|
| `DFL_TRACKING_HML_OWNER_OPT_IN` | **nome correto do opt-in** (`=1`). `DFL_TRACKING_HML_OPT_IN` **não existe** no contrato (erro de redação anterior) |
| `DFL_TRACKING_HML_OWNER_UID` | legado, 1 UID (continua válido) |
| `DFL_TRACKING_HML_TESTER_UIDS` | nova allowlist: até 8 UIDs separados por vírgula |
| `DFL_TRACKING_HML_REVOKED_UIDS` | revogação individual; vence sobre as duas listas |

## Provisionar o Muse (proprietário; após a nova candidata HML publicada)
1. Firebase Console → `dfl-finance` → Authentication → Users → copiar o **User UID** de `musehomologacao@gmail.com`.
2. Vercel → `dfl-entregas-tracking-hml` → Environment Variables (Production): criar `DFL_TRACKING_HML_TESTER_UIDS` com esse UID (mantém `DFL_TRACKING_HML_OWNER_UID` do proprietário) e conferir `DFL_TRACKING_HML_OWNER_OPT_IN=1`. Variáveis só valem na publicação HML da nova candidata (um único `[hml]` autorizado).
3. Revogar: colocar o UID em `DFL_TRACKING_HML_REVOKED_UIDS` (ou removê-lo da lista) e republicar; desabilitar a conta no Authentication e revogar tokens.
4. Regras do Firestore: **nada a publicar** para o Muse usar o Centro (a API usa Admin SDK). Leitura direta opcional: `security/firestore.hml-entregas.candidate.rules` (somente leitura de `hmlSynthetic`; mesclar com o baseline do Site; não publicar por cima).

## Gates cobertos (`scripts/test-hml-tracking-gate.cjs`, rodado no CI `hml-tracking-gate`)
Autorizada · não autorizada · revogada (incl. UID legado) · tenant errado · opt-in off/ausente · projeto/credencial produtiva · navegador produtivo · ambiente de produção · mensageria real ativa · UID inválido · limite de lista · paridade API × AuthGuard · resposta sem vazamento · `initData` só do superadmin · superadmin fora da allowlist · dados não fictícios intactos · regras só-leitura sintética.

## App real na HML (23/12/2026)
A conta aprovada pelo servidor usa o aplicativo real (mesmos componentes e motores), não uma cópia. Substitui o limite anterior (só o Centro de Acompanhamento).
- Concessão só no navegador de um build `dfl-finance` (`grantHmlOperator`); no servidor a conta continua sem privilégio de superadministrador.
- Mesmo perfil da APK candidata: Epoch1 e FIN01 ligados na HML web. A conta de teste admitida dispensa o código de autorização financeira (só ela, só em `dfl-finance`); produção mantém claims e documento de controle.
- Isolamento: CSP restringe conexões e imagens ao próprio site e Google/Firebase; WhatsApp, telefone, compartilhamento do sistema e links produtivos são bloqueados (arquivos gerados são baixados para conferência).
- Cenários: "Opções → Carregar cenários" (ou `muse-hml-tracking.cjs seed_operation`); não sobrescreve alterações. "Remover cenários" apaga só os sintéticos semeados.
- Diferenças em relação à APK: integrações Site↔Entregas que dependem do servidor recusam a conta de teste (usar o Centro de Acompanhamento); recursos nativos Android não existem no navegador.

## Publicação das regras (manual, só no projeto `dfl-finance`)
1. O arquivo publicado é cumulativo: regras HML atuais do Site (`firestore.hml.rules`) com o bloco de `security/firestore.hml-entregas.candidate.rules` inserido antes do `match /{document=**}` final. Nunca publicar o bloco sozinho nem em outro projeto.
2. Console Firebase → `dfl-finance` → Firestore Database → Regras: guardar o conteúdo atual, substituir pelo arquivo cumulativo e publicar.
3. Se o Site republicar só as regras dele, o bloco do Entregas some (falha fechada): republicar o cumulativo.

## Liberação e revogação
- Liberar: `DFL_TRACKING_HML_TESTER_UIDS` (Vercel, projeto HML, Production, exige nova publicação) e `hml_admins/{email}.active=true` (Site HML, "Liberar no Admin"; o dono dispensa este passo).
- Revogar por UID, imediato: criar o documento `hml_revoked_uids/{UID}` no Firestore `dfl-finance` (tela, APIs HML e banco negam). Apagar o documento devolve o acesso.
- Outras formas: `hml_admins/{email}.active=false` (banco) e `DFL_TRACKING_HML_REVOKED_UIDS` (próxima publicação).

## Provas locais (emuladores, 23/12/2026)
- Regras: laboratório do Site com 50 verificações antes e depois; 840 decisões comparadas em 28 caminhos, nenhuma diferente; UID revogado negado.
- Servidor: 62 rotas/métodos chamados com a conta de teste; `2xx` apenas em informações públicas, mensageria desligada (`status: off`), admissão HML e o relatório de configuração do Centro de Acompanhamento.
- Equivalência: 14 telas, build HML x build no perfil da APK, mesmos dados e relógio, faixa HML oculta: textos iguais, no máximo 0,025% de pixels diferentes.
