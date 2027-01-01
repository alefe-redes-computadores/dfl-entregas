# Centro de Homologação do Acompanhamento (Entregas HML)

Ferramenta **permanente e reutilizável** para homologar o acompanhamento de pedido (Site × Entregas) sem WhatsApp real, sem Supabase produtivo e sem dados de clientes. Complementa o Centro do Site (`/hml` no `dfl-site-tracking-hml`).

## O que é
- Tela `/hml` e rota interna `POST /api/internal/hml-tracking` **somente no projeto Vercel `dfl-entregas-tracking-hml`**. Em produção ambos respondem 404.
- Ações: `status` (estado e versão), `restore` (= `prepare`, agora limpa o sintético antes de recriar), `advance` (próximo estado do cenário, idempotente; ver `DFL-HML-ENTREGAS-MUSE-20261221.md`), `prepare` (cria 4 pedidos fictícios `dfl-hml-acomp-*`: recebido, preparando, pronto, saiu para entrega + 1 rota fictícia + configuração do acompanhamento em modo MANUAL), `issue` (gera link fictício de uso único para o Site de homologação), `reset` (apaga só o que tem a marca `hmlSynthetic` e o tenant `DFL_HML_A`).
- Reaproveita os contratos existentes (emissão, troca, sessão, status estrito, revogação). Não cria contrato novo.

## Isolamento (gate fail-closed)
O Centro só abre se **todas** as condições forem verdadeiras: `DFL_HML_TRACKING_ENABLED=1`; tenant `DFL_HML_A`; Firebase do navegador = `dfl-finance`; credencial do servidor (Admin) = `dfl-finance`; nenhum projeto produtivo (`dfl-painel`, `da-familia-lanches`); nenhuma variável de envio real/banco produtivo ativa (`DFL_BOT_*`, `DFL_MESSAGING_*`, `DFL_MANUAL_MESSAGING_*`, `DFL_TRACKING_AUTO_*`, Supabase, WhatsApp, pagamentos).
O administrador de teste só é aceito com: opt-in `DFL_TRACKING_HML_OWNER_OPT_IN=1`, UID igual a `DFL_TRACKING_HML_OWNER_UID` **e** o gate completo. Um UID sozinho não basta. O superadministrador operacional continua como antes.
Os pedidos são retirada/entrega **fictícios** sem telefone real, sem e-mail e sem endereço real. Os avisos (WhatsApp) ficam sem nenhum evento habilitado.

## Coordenação com a PR #33
Arquivos novos + uma alteração mínima em `lib/tracking/gate1/security.ts` (autorização do dono de teste). Nenhum arquivo em comum com a PR #33. Teste registrado em workflow próprio (`dfl-hml-tracking-protection.yml`) para não colidir com `main.yml`.

## Passos do dono (depois do deploy da HML do Entregas)
1. Firebase `dfl-finance` → Authentication → Domínios autorizados: adicionar `dfl-entregas-tracking-hml.vercel.app`.
2. Vercel → `dfl-entregas-tracking-hml` → Environment Variables: criar `DFL_HML_TRACKING_ENABLED=1`; conferir `DFL_TRACKING_GATE1_ACTIVE=1`, `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED=1` e `DFL_TRACKING_HML_OWNER_OPT_IN=1`.
3. Vercel → `dfl-site-tracking-hml`: `DFL_SITE_TRACKING_ENABLED=1` (somente isso; nenhuma variável `DFL_SITE_TRACKING_AUTO_*`).
4. Abrir `https://dfl-entregas-tracking-hml.vercel.app/hml`, entrar com a conta de administrador de teste, conferir "Firebase do servidor: dfl-finance" e clicar em **Preparar cenários**.
5. Clicar em **Gerar link** num cenário e abrir o link no Site de homologação.
