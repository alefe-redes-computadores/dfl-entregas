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

Limite declarado: a visualização operacional completa do app (Home, Rotas etc.) continua exclusiva do superadministrador, porque sua camada de dados grava no tenant; o Muse homologa o Centro e as jornadas Site↔Entregas fictícias.
