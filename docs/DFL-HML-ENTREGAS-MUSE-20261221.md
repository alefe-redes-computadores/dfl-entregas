# Homologação do Entregas pelo Muse — mecanismos, estratégia e estado

Sem senhas, tokens ou segredos neste documento. Complementa `DFL-HML-ENTREGAS-ACOMPANHAMENTO-20261221.md` e o Centro do Site (`DFL-HML-SEED-MUSE-20261221.md`, repositório do Site).

## 1. Mecanismos disponíveis (no repositório, prontos)
| Mecanismo | Para quê | Onde |
|---|---|---|
| Centro `/hml` (tela) | Operar cenários à mão: restaurar, avançar estado, gerar link, reset seguro | `components/hml/HmlTrackingCenter.tsx` |
| Rota `POST /api/internal/hml-tracking` | Mesma operação por API: `status`, `restore` (= `prepare`), `advance`, `issue`, `reset` | `app/api/internal/hml-tracking/route.ts` |
| Cliente do Muse | Chamar a rota sem navegador, com validação fail-closed do domínio | `scripts/hml/muse-hml-tracking.cjs` (teste: `scripts/test-hml-muse-client.cjs`) |
| Laboratório web hermético | Jornada completa do app (cadastro, rota, acerto, imagens) com emulador e dados fictícios, sem rede real | `scripts/test-r85-browser-lab.cjs` (job `chromium` do CI) |
| Gates do APK | Assinatura, perfil Epoch1/FIN01, marcadores no artefato final | `.github/workflows/main.yml` |

## 2. Cenários e transições (todos fictícios, marca `hmlSynthetic`, tenant `DFL_HML_A`)
- Retirada: recebido → em preparo → pronto → entregue.
- Entrega com motoboy fictício e rota fictícia: saiu para entrega → entregue.
- `advance` grava só os carimbos do próximo estado e reconcilia o ledger; só os eventos novos entram (impressão digital determinística), então repetir não duplica. Pedido entregue é terminal (`changed:false`).
- `restore` limpa pedidos, concessões, aceites e ledger sintéticos do tenant e recria os quatro cenários no estado inicial. `reset` só limpa. Nada fora da marca e do tenant é tocado.
- Nenhuma mensagem real: `event_modes` vazio (sem WhatsApp), nenhuma variável de envio real/Supabase/pagamento pode estar ativa (o gate fecha).

## 3. Como o Muse opera (runbook)
1. Pré-requisitos do dono (uma vez; já listados no documento do Centro): Google ativo e domínios HML no Firebase `dfl-finance`; variáveis `DFL_HML_TRACKING_ENABLED=1`, `DFL_TRACKING_GATE1_ACTIVE=1`, `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED=1`, `DFL_TRACKING_HML_OWNER_OPT_IN=1`, `DFL_TRACKING_HML_OWNER_UID`; Protection Bypass for Automation gerado e entregue por canal privado.
2. Para autenticar sem popup do Google, a conta de teste dona precisa também do método e-mail/senha ativo no `dfl-finance` (decisão do dono; alternativa: fornecer um ID token válido na variável `HML_ID_TOKEN`).
3. Variáveis do cliente: `HML_BASE_URL` (somente `*-tracking-hml.vercel.app`; produção é recusada), `HML_ID_TOKEN` ou `HML_API_KEY`+`HML_EMAIL`+`HML_PASSWORD`, `HML_BYPASS_SECRET` opcional.
4. Jornada integrada: `restore` → `issue <cenário>` (link de uso único para o Site HML) → abrir o link no Site HML → `advance <cenário>` → conferir no Site o novo estado → repetir até entregue → `reset`.

## 4. O que foi e o que não foi verificado
- Verificado: lógica pura das transições e do gate (48 checks), cliente do Muse (10 checks), `tsc`, isolamento do `/hml` fora do APK e do build estático.
- **Não verificável por este executor:** a capacidade real do Muse de operar navegador/Android (é outro agente; não há como testá-lo daqui). Por isso a estratégia abaixo não depende dele.
- **Não provado ao vivo:** emissão/troca/status contra o Firestore da HML e leitura do link pelo navegador do Site; dependem do deploy da HML e da certificação de isolamento (PR #185 do Site, aguardando publicação).

## 5. Estratégia complementar (sem transferir tudo ao proprietário)
- Web: o laboratório hermético (`chromium` no CI) já automatiza as jornadas do app sem depender do Muse nem do dono; a jornada Site↔Entregas ao vivo usa o cliente acima com o Muse ou, se o Muse não operar navegador, o mesmo script roda no CI/terminal com as variáveis do dono.
- Android: o APK é o mesmo pacote web em Capacitor; a lógica é coberta pela automação web. Ficam para o dono apenas as verificações nativas (instalação sobre a versão anterior, atualizador, permissões, compartilhamento). Automação de emulador Android no CI não foi criada (custo de minutos e manutenção sem ganho proporcional).

## 6. APK de homologação
O APK `DFL-Entregas-756-ac74de25…` cobre o código atual do app (o Centro e a rota HML ficam fora do pacote por desenho). Mudanças deste lote são somente servidor/web HML e documentação, então **não é necessário gerar outro APK**. Um APK apontando para o Firebase de homologação exigiria a configuração web do `dfl-finance` como segredos do repositório (decisão e ação do dono); não foi feito.

## 7. Governança de deploys
Conforme `DFL-GOVERNANCA-VERCEL-E-HML-20261221.md` (Site): projetos HML só buildam commits com `[hml]` na mensagem; produção só builda `main`. Este lote não usa `[hml]` porque a publicação da HML do Entregas só deve ocorrer após a certificação de isolamento ao vivo.
