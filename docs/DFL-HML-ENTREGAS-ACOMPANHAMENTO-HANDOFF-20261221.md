# Handoff — Centro de Homologação do Acompanhamento (para o executor do Entregas)

Origem: chat DFL Site. **Não é engenharia concorrente**: patrimônio entregue para absorção pelo executor responsável do Entregas. Sem merge, sem PR, sem APK.

## Onde está
- Repositório `dfl-entregas`, branch **`claude/dazzling-brown-nhjuyu`**, código no commit **`13131d4d`** (base `origin/main` `d36a8789`). Esta nota vem em commit seguinte da mesma branch.

## Arquivos
Novos: `lib/tracking/hml/policy.ts` (funções puras: gate, dono de teste, cenários), `app/api/internal/hml-tracking/route.ts` (POST `status|prepare|issue|reset`), `app/hml/page.tsx` (404 fora da HML), `components/hml/HmlTrackingCenter.tsx`, `scripts/test-hml-tracking-gate.cjs`, `.github/workflows/dfl-hml-tracking-protection.yml`, `docs/DFL-HML-ENTREGAS-ACOMPANHAMENTO-20261221.md`.
Alterados: `lib/tracking/gate1/security.ts` (`authorizedOwner` aceita também o dono de teste via `hmlOwnerAllowed`; superadmin intacto); `scripts/test-r249-gate1-tracking.cjs` e `scripts/test-r254-bridge-handshake.cjs` (só incluem o módulo `policy` nos mocks de `security.ts`).
Conflito semântico a revisar: a PR #33 não toca esses arquivos (`git diff --name-only`), mas `security.ts` é o ponto de autorização do acompanhamento: conferir que #33 e as ONE paralelas não alteram `authorizedOwner`.

## Contratos
Inalterados: `dfl.tracking.access` v1 (issue/revoke/authorize/status), `dfl.tracking.confirm`, `dfl.tracking.sync`. O Centro chama internamente `capabilities`, `confirmInternalDelivery`, `reconcileConfirmedEvents`, `issueGrant`, `revokeGrant`. Link: `https://<DFL_HML_SITE_PUBLIC_HOST ou dfl-site-tracking-hml.vercel.app>/acompanhar#t=<token>` (formato lido por `TrackingExperience.tsx` do Site). Dados: `deliveries/dfl-hml-acomp-{recebido,preparando,pronto,saiu}`, `routes/dfl-hml-rota-1`, `tracking_capabilities_v1/DFL_HML_A` (MANUAL, `event_modes:{}` ⇒ nenhum aviso/WhatsApp), todos `hmlSynthetic:true`.

## Evidência (`npm ci && node scripts/test-hml-tracking-gate.cjs`)
`ok hml tracking gate (41 checks)`: gate (flag, tenant, Firebase do navegador e do servidor, projetos produtivos, Supabase/WhatsApp/AUTO bloqueiam); dono de teste (UID+opt-in+gate; UID sozinho negado; ambiente vazio nega); 4 cenários projetados por `projectPublicTracking` com status `received/preparing/ready/out_for_delivery` e `validateStrictPublicProjection`; sem dado privado; sem e-mail; sem eventos de aviso; rota sem rede/Supabase/WhatsApp; ordem 404→auth→gate; página 404 fora da HML; superadmin preservado. Também `tsc --noEmit` limpo e testes r249/r250/r251/r252/r253/r254/r299 P9 passando.
**Não provado** (só ao vivo): emissão/troca/status contra o Firestore da HML; navegador do Site consumindo o link; reset em dados reais.

## Variáveis (Vercel `dfl-entregas-tracking-hml`)
`DFL_HML_TRACKING_ENABLED=1` (nova, não criada); já existem: `DFL_TRACKING_TENANT_ID` (DFL_HML_A), `DFL_TRACKING_HML_OWNER_UID`, `DFL_TRACKING_S2S_KEYS_JSON`, `NEXT_PUBLIC_FIREBASE_*` e `FIREBASE_SERVICE_ACCOUNT_JSON` (dfl-finance). A conferir/ligar: `DFL_TRACKING_GATE1_ACTIVE=1`, `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED=1`, `DFL_TRACKING_HML_OWNER_OPT_IN=1`. Opcional `DFL_HML_SITE_PUBLIC_HOST`. Site HML: `DFL_SITE_TRACKING_ENABLED=1` (hoje `0`). Valores nunca foram lidos.

## Pendências reais
1. Absorção e merge pelo executor do Entregas (merge em `main` aciona build de produção: coordenar com a #33; cota Vercel esgotada até 22/12).
2. Deploy da HML do Entregas (hoje roda deploy de branch antigo).
3. Firebase `dfl-finance`: Google ativo e domínio `dfl-entregas-tracking-hml.vercel.app` autorizado.
4. Revalidar que o Site alcança o Entregas HML através da proteção SSO (ponte certificada em R254/R255).
5. Certificação de isolamento no doc do Site `docs/DFL-HML-ISOLAMENTO-CERTIFICACAO-20261221.md`; até lá, não executar `prepare/issue/reset`.
