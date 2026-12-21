# DFL Entregas HML — variante Android permanente de homologação

Sem senhas, tokens ou segredos neste documento. Complementa `DFL-HML-ENTREGAS-MUSE-20261221.md` (Centro `/hml`, cliente do Muse) e a governança Vercel/HML do Site.

**Estado:** preparada e testada de forma hermética. **Nenhum APK HML foi gerado** (nenhum intermediário desnecessário), nenhum seed/reset/operação externa foi executado, nenhuma configuração externa foi alterada. A geração depende dos gates da seção 6.

## 1. Identidade (coexistência com o app produtivo)
| Item | Produção | HML |
|---|---|---|
| applicationId | `com.dfl.entregas` | `com.dfl.entregas.hml` |
| Nome no aparelho | DFL Entregas | DFL Entregas HML |
| Ícone | oficial | oficial + selo âmbar "HML" (`assets/hml/`) |
| Selo dentro do app | — | faixa âmbar fixa "Homologação" (`components/layout/HmlVariantBadge.tsx`) |
| Esquema de link da ponte Admin | `dflentregas://` | `dflentregashml://` |
| FileProvider | `${applicationId}.fileprovider` | derivado do applicationId (sem colisão) |
| Armazenamento / sessão / WebView | do applicationId produtivo | **segregados por applicationId**: Android isola dados, cache e WebView por pacote; nenhum dado local do app produtivo é lido ou alterado |
| Atualizador in-app | canal certificado da `main` | **desligado** (`checkCertifiedAndroidApk` retorna estado neutro na HML) |
| Firebase | produção | somente `dfl-finance`; `lib/firebase.ts` recusa qualquer outro projeto na variante HML |
| Financeiro | Epoch1/FIN01 conforme perfil | proibido (o gate fecha o build); sem origem de servidor financeiro |
| Assinatura | keystore estável (`DEBUG_KEYSTORE_BASE64`) | mesma keystore estável (identidade de certificado do dono preservada) |

O pacote Java/namespace permanece `com.dfl.entregas` (os patches nativos e plugins dependem dele); só a identidade instalável muda (`scripts/patch-android-hml-variant.mjs`). O app produtivo, sua assinatura, sessão, armazenamento, Epoch1/FIN01 e atualizador **não são tocados**: workflow separado (`.github/workflows/apk-hml.yml`, só `workflow_dispatch`, `contents: read`, sem Release, sem push).

## 2. Variáveis e secrets exigidos (nomes exatos e finalidade)
Repository **variables** (valores públicos de configuração do app Web Firebase de HML):
| Nome | Finalidade |
|---|---|
| `DFL_HML_FIREBASE_PROJECT_ID` | deve ser `dfl-finance` (o gate recusa outro) |
| `DFL_HML_FIREBASE_AUTH_DOMAIN` | deve ser `dfl-finance.firebaseapp.com` |
| `DFL_HML_FIREBASE_STORAGE_BUCKET` | bucket do app Web HML |
| `DFL_HML_FIREBASE_MESSAGING_SENDER_ID` | sender ID do app Web HML |
| `DFL_HML_FIREBASE_APP_ID` | App ID do app Web HML |
| `DFL_HML_GOOGLE_SERVER_CLIENT_ID` | client OAuth (tipo Web) do `dfl-finance` para o login Google; **diferente** do de produção (o gate compara) |

Repository **secret**:
| Nome | Finalidade |
|---|---|
| `DFL_HML_FIREBASE_API_KEY` | chave de API do app Web HML (identificador de cliente; tratada como secret por higiene) |

Reaproveitados, sem alteração: `NEXT_PUBLIC_GEOAPIFY_API_KEY` (mapas) e `DEBUG_KEYSTORE_BASE64` (assinatura estável). Os secrets `NEXT_PUBLIC_FIREBASE_*` de **produção não são lidos** pelo workflow HML.

**Procedimento seguro (pelo dono):** GitHub → Settings → Secrets and variables → Actions (UI), ou `gh variable set NOME` / `gh secret set DFL_HML_FIREBASE_API_KEY` lendo o valor do terminal/stdin, sem colar em chat, issue, PR ou commit. Valores vêm do Console Firebase `dfl-finance` → Configurações do projeto → app Web "DFL Entregas HML".

**Proibido no cliente Android:** service account, chave privada, Admin SDK, `GOOGLE_APPLICATION_CREDENTIALS`, Supabase, WhatsApp. O gate (`scripts/apk-hml-gate.cjs prepare`) reprova o build se qualquer variável com esses nomes existir no ambiente.

## 3. Configuração do Firebase `dfl-finance` (pelo dono, antes do primeiro APK)
1. Criar app **Web** "DFL Entregas HML" (fonte das variáveis acima) e registrar app **Android** `com.dfl.entregas.hml` com as impressões digitais da keystore estável: SHA-1 `D5601C8C2D17E73C00FB3989B91E183353EBD74B` e SHA-256 `23EC9C8D4D153AB0F5D99DA3E36519A51BD1D3F116357CFCEE2C7F0826130CFB` (públicas; nada secreto).
2. Authentication: provedor Google ativo; criar a conta de teste do operador (e a do Muse, se ele operar Android) — contas **exclusivas de teste**, nunca contas reais.
3. Firestore: ver seção 4. Nada é publicado antes da certificação de isolamento do Site.

## 4. Regras do Firestore (candidata, não publicada)
`security/firestore.hml-entregas.candidate.rules`: deny-by-default; somente os UIDs de teste listados leem/escrevem; nenhum UID de produção. As regras são **únicas por projeto**: o `dfl-finance` já tem `firestore.hml.rules` do Site (baseline DENY ALL). O texto candidato deve ser **mesclado** a esse arquivo (não substituí-lo) e publicado só após a certificação de isolamento ao vivo do Site e autorização do dono. Reversão: republicar o baseline DENY ALL. Contrato estático testado em `scripts/test-hml-entregas-rules.cjs`.

## 5. Identidade do Muse
- Conta exclusiva de teste (e-mail/senha ou ID token), jamais conta do dono real; uma entrada separada na lista de UIDs.
- Privilégios mínimos: para o Centro `/hml` o Muse usa só a API por token (UID autorizado por `DFL_TRACKING_HML_OWNER_UID`, restrita ao tenant `DFL_HML_A` e a dados `hmlSynthetic`); só entra nas regras do Firestore se operar o app Android.
- Revogável: remover o UID (regras e variável), desabilitar a conta no Authentication, revogar tokens de sessão.
- Proteção contra efeitos produtivos: build/variante sem Epoch1/FIN01, projeto único `dfl-finance`, sem mensagens reais (`event_modes` vazio), sem cobrança, sem credencial administrativa, sem acesso a `dfl-painel`/`da-familia-lanches`.
- **Capacidade real do Muse em Android não é presumida nem verificável por este executor.** Será validada quando disponível; até lá, laboratórios herméticos (emulador + Chromium, dados fictícios) são patrimônio complementar, **não substituem** a homologação ao vivo.

## 6. Gates antes de gerar o APK HML (nada disso foi executado)
1. Variáveis/secret da seção 2 configurados e app Android registrado (seção 3).
2. Certificação de isolamento ao vivo do Site concluída (PR #185 publicada e verificada) e regras mescladas/autorizadas.
3. Autorização do dono para gerar. Então: Actions → "Build Android APK DFL Entregas HML" → Run workflow (uma vez).
O workflow roda tsc, pré-APK, `test-app-variant-hml`, gate de ambiente, isola `/api` e `/hml`, constrói, aplica a identidade HML, assina com a keystore estável, valida o certificado (SHA-1/SHA-256) e confere o APK final (`package`, nome, perfil embutido, ausência de `/hml` e `/api`). O artefato `DFL-Entregas-HML-<run>-<sha>` vale 14 dias. O APK 756 (produção, perfil homologado) continua válido e inalterado.

## 7. Hospedagem do Centro HML (governança Vercel)
Projeto `dfl-entregas-tracking-hml`: só builda commits com `[hml]` na mensagem; nenhuma ativação hospedada antes da certificação complementar do Site; limite de deployments da plataforma respeitado, sem contorno.

## 8. Testes herméticos
`scripts/test-app-variant-hml.cjs` (45 verificações, incluindo patches contra um projeto Capacitor realmente gerado) e `scripts/test-hml-entregas-rules.cjs`, no workflow `dfl-hml-tracking-protection.yml`.
