# Publicação hospedada do Entregas HML — preparação, estado observado e gates

Sem valores de variáveis, tokens ou segredos neste documento (só nomes). Complementa `DFL-HML-ENTREGAS-ACOMPANHAMENTO-20261221.md`, `DFL-HML-ENTREGAS-MUSE-20261221.md` e `DFL-HML-ANDROID-INFRAESTRUTURA-20261221.md`.

## 1. Dependências externas (informadas pelo dono em 21/12/2026)
Site HML publicado (`ba41cdc7085d`); gates de segregação do Site aprovados; seed do Site validado (14 pedidos e 5 cupons fictícios, zero não fictícios); conta exclusiva do Muse cadastrada; credenciais Google e bypass exclusivo no cofre do Muse. A homologação inicial do Site aguarda o GO definitivo. Este executor não viu nem manipulou nenhuma credencial.

## 2. Estado observado do projeto Vercel `dfl-entregas-tracking-hml` (somente leitura; valores não decifrados)
- Domínio `dfl-entregas-tracking-hml.vercel.app`; proteção SSO ativa em todos os deployments (o Muse entra pelo bypass exclusivo já guardado).
- **Sem trava `[hml]`:** os 5 deployments mais recentes são de commits da branch `claude/epic-fermat-is4y8s` sem a marca (docs e design). Cada push consome cota. A governança do Site exige "Ignored Build Step" só com `[hml]`; ele é configuração do **painel** do projeto, não do repositório. Não usei `vercel.json`: ele poderia sobrepor a trava já configurada no projeto de produção.
- Variáveis presentes (nomes): `NEXT_PUBLIC_FIREBASE_API_KEY/AUTH_DOMAIN/STORAGE_BUCKET/MESSAGING_SENDER_ID/APP_ID/PROJECT_ID` (todos os ambientes), `DFL_TRACKING_GATE1_ACTIVE`, `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED`, `DFL_TRACKING_BRIDGE_PROBE_CERTIFIED`, `DFL_TRACKING_BACKGROUND_CAPTURE`, `DFL_TRACKING_TENANT_ID`, `DFL_TRACKING_S2S_KEYS_JSON`, e só no ambiente **Production**: `DFL_TRACKING_HML_OWNER_UID`, `DFL_TRACKING_HML_OWNER_OPT_IN`, `FIREBASE_SERVICE_ACCOUNT_JSON` (Admin do servidor, sensível).
- **Ausente:** `DFL_HML_TRACKING_ENABLED` (o Centro fica fechado sem ela, por desenho fail-closed).
- **Atenção de ambiente:** as variáveis do dono de teste e a credencial Admin existem só em Production. Deploys de branch (Preview) não as recebem, então o Centro só funciona num deploy do ambiente Production do projeto. Confirmar no painel qual é a branch de produção do projeto (ou copiar as variáveis para Preview, decisão do dono).
- Valores não verificáveis daqui: `DFL_TRACKING_TENANT_ID` precisa ser `DFL_HML_A`, e `FIREBASE_SERVICE_ACCOUNT_JSON` precisa ser do `dfl-finance` (o gate recusa qualquer divergência e projetos produtivos, e não grava nada se falhar).

## 3. Passos do dono (painel; nada disto foi feito por este executor)
1. Vercel → projeto → Settings → Git → **Ignored Build Step** do projeto HML: construir somente se a mensagem do commit contiver `[hml]` (comando equivalente: `echo "$VERCEL_GIT_COMMIT_MESSAGE" | grep -qi '\[hml\]' && exit 1 || exit 0`).
2. Criar `DFL_HML_TRACKING_ENABLED=1` e garantir o escopo de ambiente correto (item "Atenção" acima).
3. Firebase `dfl-finance` → Authentication → Domínios autorizados: `dfl-entregas-tracking-hml.vercel.app`.

## 4. Plano de publicação (após os passos 1–3 e o GO)
1. **Um** commit vazio de código com `[hml]` na mensagem (nunca em `main`, sem force-push, sem CLI Vercel) para gerar o único deployment necessário; respeitar a janela da cota (limite de plataforma não é contornado).
2. Verificação somente leitura: `node scripts/hml/muse-hml-tracking.cjs status` (domínio HML apenas; token e bypass do cofre do Muse). Esperado: Firebase servidor e navegador = `dfl-finance`, tenant `DFL_HML_A`, pedidos não fictícios = 0, nenhuma variável de envio real.
3. Só então: `restore` (cenários fictícios) → `issue` (link de uso único) → abrir no Site HML → `advance` até entregue → `reset`. Nenhuma mensagem real; `event_modes` vazio.
4. Qualquer divergência no passo 2 interrompe tudo (nada é gravado).

## 5. Estado
Nada hospedado foi ativado, nenhum seed/reset/restauração foi executado, nenhum deploy foi disparado, nenhum APK foi gerado. Merge e publicação produtivos em HOLD.

## 6. Verificação em leitura antes do commit `[hml]` (21/12/2026, ~21:45 UTC)
- **Informado pelo dono:** Ignored Build Step (só `[hml]`), domínio HML autorizado no Firebase Authentication, `DFL_HML_TRACKING_ENABLED=1` só em Production, branch de produção do projeto = `claude/epic-fermat-is4y8s`, domínios customizados preservados, credencial Admin preservada.
- **Verificado por este executor (somente leitura):** HEAD local = remoto = `82dab5bf`; `DFL_HML_TRACKING_ENABLED` existe, escopo Production; `DFL_TRACKING_TENANT_ID`, `DFL_TRACKING_HML_OWNER_UID/OPT_IN`, `DFL_TRACKING_GATE1_ACTIVE`, `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED`, `DFL_TRACKING_BRIDGE_PROBE_CERTIFIED`, `DFL_TRACKING_S2S_KEYS_JSON` e `FIREBASE_SERVICE_ACCOUNT_JSON` existem em Production; `NEXT_PUBLIC_FIREBASE_*` em todos os ambientes; proteção SSO ativa em todos os deployments; último deployment da HML = `7112fbab` (os três commits seguintes foram barrados pelo limite de deploys). Valores não foram decifrados.
- **Ainda NÃO verificado (só o `status` do Muse prova):** tenant efetivo, projeto da credencial Admin, domínio autorizado, zero pedidos não fictícios, ausência de envio real.
- **Cota:** último bloqueio às 20:50 UTC; poucos deployments saíram da janela móvel desde então. Este commit é a **única** tentativa autorizada; se a plataforma recusar de novo, não há nova tentativa até haver evidência de liberação.
