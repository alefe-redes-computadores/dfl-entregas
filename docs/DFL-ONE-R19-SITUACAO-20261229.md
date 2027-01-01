# Situação dos mandatos R19 (E01–E38 e C01–C12) — 29/12/2026

| Item | Situação | Evidência ou o que falta |
|---|---|---|
| E04 conferência Pix no card | implementado, aguardando certificação | `components/operation/PixReceiptCheck.tsx` |
| E06 nova tentativa no card | parcial | decisão no card (`hooks/useRedeliveryDecision.ts`); falta jornada renderizada com pedido do cliente e paradas agrupadas |
| E07 ordem por rota | implementado, aguardando certificação | `components/routes/RouteOrderingChoice.tsx`; falta levar à ficha da rota (V12) |
| E09 central de comunicação | parcial | histórico mais limpo e abas Cliente/Integração (V14); falta a hierarquia completa do V10 |
| E13 saldo negativo | implementado, aguardando certificação | `scripts/tests/stock-beverage-auto.test.ts`, `verify-v100-4-stock-authority.cjs` |
| E14–E15 sem aviso repetido, pendência única | implementado, aguardando certificação | Início e Central |
| E16–E18 reconciliação | parcial | `/estoque/reconciliar`; falta mostrar a origem completa da divergência |
| E03, E05, E08 | parcial | card compacto orienta a cobrança (V06); faltam paradas agrupadas (V08) e ficha e relações (V09) |
| E20 Home aprovada preservada | atendido | só entrou a pendência de estoque |
| E30–E38 Ligeiro transversal | parcial | estoque e pendências; falta percorrer V18–V23 |
| C01–C12 sem avisos concorrentes | parcial | aviso de saldo substituído; falta auditoria dos demais avisos (Entregas e Site) |

Nada foi publicado em HML nem em produção; não há APK novo.

## Atualização: referências recuperadas (E27–E29, V14, V15)

| Item | Estado | Observação |
|---|---|---|
| E27/E28/E29 | aplicado nas telas tocadas | Ligeiro único; cores do app, não as do desenho; observação substitui o alerta em vez de somar. |
| V14 | implementado, aguardando certificação | Abas Cliente/Integração, linha que abre com destinatário e situação. O texto da mensagem e a "falha" confirmada não são informados pela fonte atual, então não são exibidos; o reenvio segue só pela revisão do servidor. |
| V15 | implementado, aguardando certificação | Bloco da última baixa automática na ficha do produto; com saldo negativo, um único aviso com "Conferir estoque". |
| Pix (E04) | implementado, aguardando certificação | Sem antecipação é recebido na entrega; o Entregas passa a aceitar o aviso "já paguei" do Site (`order.pix_payment_informed`), sem confirmar pagamento. |

## Atualização: retomada da engenharia (mandato "Immediate Execution Resumption")

| Item | Estado | Observação |
|---|---|---|
| V08 paradas agrupadas | implementado, aguardando certificação | A cobrar, Pix a receber, recebido e plataforma separados (`StopFinanceLine`); linhas da parada reorganizadas. |
| V09 ficha do pedido | implementado, aguardando certificação | Relacionamentos (cliente, rota com posição, motoboy) e destino recorrente pelo Ligeiro. |
| V10 mensagens | implementado, aguardando certificação | Por dia e com ícone do assunto. A fonte manual não informa avisos de cobrança, texto nem leitura; nada disso é exibido. |
| V12 ficha da rota | implementado, aguardando certificação | Nome, cobrança e nova tentativa em cada parada; totais seguem no painel financeiro. |
| V18 criação de rota | implementado, aguardando certificação | Entregas sem rota e concentração por bairro. A rota real é criada sem escolher entregas, então não há contador de selecionadas. |
| V19 a V22 | atendidos pelas peças acima | Card com conferência de Pix, ficha com destino recorrente, paradas com nova tentativa, mensagens com aviso de incerteza. |
| V23 reconciliação | implementado, aguardando certificação | `/estoque/reconciliar` com pedido de origem, contagem física e ajuste. |
| C01–C12 | parcial | Removidos o aviso de Pix duplicado na ficha e o segundo aviso de estoque baixo no produto. Os demais seguem para o roteiro Muse. |

## Candidata consolidada para homologação

Código de aplicação: `8b6c42cc4e62` (os commits seguintes são só documentação). Gates: 528 suítes locais; no GitHub, `search-and-regression`, `chromium`, `firestore-emulator`, build estático e `hml-tracking-gate` verdes.

### Roteiro Muse (dados de teste, sem mensagens reais)

1. Parada com dois pedidos (um pago, um a cobrar): card fechado e aberto mostram cada valor no seu grupo.
2. Ficha de um pedido em rota: Relacionamentos (cliente, parada N de M, motoboy); endereço com três entregas concluídas mostra "Destino recorrente".
3. Pix sem antecipação: "Pix a receber na entrega"; "já paguei" do Site aparece como aviso, sem confirmar.
4. Ficha da rota: cada parada com nome, cobrança e nova tentativa.
5. Mensagens do pedido: abas Cliente e Integração, agrupadas por dia.
6. Nova rota com entregas sem rota: Ligeiro informa a quantidade e o bairro repetido.
7. Produto com saldo negativo ou baixo: um único aviso; reconciliar preserva o histórico.

Limitações: a auditoria manual não informa texto, leitura nem avisos de cobrança; a revisão de avisos concorrentes foi nas telas tocadas. Sem APK novo, sem produção.

## Par em laboratório: Entregas `7b9500eb3405` × Site `296d0c89e238` (29/12/2026)

Cópias isoladas das duas revisões publicadas, banco e login emulados, dados fictícios. Não é homologação hospedada nem de aparelho.

| Cenário | Resultado |
|---|---|
| D01 sem cobrança | passou: falha, pedido do cliente, loja confirma, nova rota, entregue; total R$ 29,00 |
| D02 com taxa de R$ 5,00 | passou: proposta, aceite do cliente, entrega, taxa recebida à parte uma vez; pedido segue R$ 29,00 |
| D02 recusa | passou: cliente vê "A loja não conseguiu confirmar", "Falar com a loja" e "Pedir de novo" |
| D02 × D04 encerramento | passou: aceite na tela antiga recusado (404), sem cobrança |
| D05 link reutilizável | passou: uso único, reemissão, dois aparelhos com o ensaio ligado, "Este link foi desativado" ao desligar |
| Pix "já paguei" | passou: chega ao Entregas como aviso, sem marcar como pago |
| Pix antecipado | passou: saída bloqueada até a confirmação; confirmar de novo não duplica |
| Pix na entrega | passou: sai com cobrança pendente |
| Troca do momento do Pix | passou: aceita antes da saída; recusada depois da saída e depois de confirmado |
| Envio automático (falha, saída, conclusão) | passou sem o botão manual |
| Pix "chave copiada" | **não chega na configuração atual da HML do Site**: falta `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED=true`. Com a variável ligada no laboratório, chega. |

Observação para o Site: na linha do tempo do cliente, "Aceito" e "Pronto" aparecem sem registro mesmo depois de o pedido avançar.

## Par em laboratório com a candidata do Site `fe9f63dfe49b` (29/12/2026)

| Cenário | Resultado |
|---|---|
| Pix "chave copiada" e "já paguei" | passou, um evento de cada mesmo com dois toques; a cópia chega com e sem as variáveis `DFL_BOT_*` no Site |
| Confirmação pelo Admin do Site | passou: Entregas marca pago; segunda confirmação devolve `changed:false` |
| Confirmação pelo Entregas | **não chega ao Site na configuração atual**: o Entregas não tem `DFL_BOT_PIX_SYNC_ENABLED`; o aviso fica pendente e a tela oferece "Conferir sincronização com o Site" |
| Mesma variável no Entregas | **a proteção da homologação recusa o acesso inteiro** ("variável de envio real ou banco produtivo ativa") |
| Linha do tempo (Admin do Site: aceito, em preparo, pronto) | com `DFL_BOT_ACCEPTANCE_SYNC_ENABLED=1` no Site, "Aceito" confirmado e "Pronto" como etapa atual |
| Centro de Homologação do Site com as variáveis `DFL_BOT_*` | **recusa preparar cenários** (`PRODUCTIVE_INTEGRATION_CONFIGURED`) |

No pedido `site_a458eaf8b2ae` o "Pronto" não foi marcado (o roteiro só aceitou e pôs em preparo).

## Espelho Pix entre as homologações (mandato "Controlled HML Pix Convergence", 29/12/2026)

**Causa.** A proteção da HML do Entregas recusava todo o acesso quando existia `DFL_BOT_PIX_SYNC_ENABLED`, e a conta
de teste não tinha caminho no servidor para enviar a confirmação Pix.

**Correção.** `lib/tracking/hml/policy.ts` aceita só `DFL_BOT_PIX_SYNC_ENABLED="true"` e só com
`DFL_SITE_INTEGRATION_URL` exatamente igual ao endereço de eventos do Site de homologação. As outras integrações,
inclusive `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED`, continuam fechando o acesso; Pix manual (que gera mensagem) nunca
sai por este caminho. A conta de teste envia a confirmação já gravada pelo encaminhamento restrito
(`/api/internal/hml-relay`) e só vê "sincronizada" com o recibo do Site.

**Laboratório** (Entregas `226cb017` × Site `8d57d1ec`, Site sem nenhuma `DFL_BOT_*`, pedidos fictícios):

| Caso | Resultado |
| --- | --- |
| Confirmar no Entregas → Site pago → retorno ao Entregas | passou |
| Repetir a sincronização e confirmar de novo no Admin do Site | passou, sem segunda baixa (`changed:false`) |
| Site fora do ar na confirmação, depois "Conferir sincronização" | passou na terceira tentativa |
| Admin do Site confirma com o Entregas fora, Entregas confirma depois | passou; a prova do Admin não foi sobrescrita |
| "Chave copiada" e "Já fiz o Pix" (toques repetidos) | chegaram e não marcaram pago |
| Preparar cenários do Site e acesso da conta de teste no Entregas | passaram |

Não conferido por captura: o aviso amarelo de "sincronização ainda não confirmada" no momento da falha (há teste da
rota). No caso da corrida, o reenvio Site → Entregas do aviso do Admin ficou na fila do Site com falha 502 da queda
simulada; o reenvio é do Site.

**Retorno.** Candidata anterior: `7b9500eb` (`dpl_5xG8tmjEq6k4ZUN6TVzcF9JhE6Q2`). Para desligar só o espelho:
`DFL_BOT_PIX_SYNC_ENABLED=false` e publicar de novo.

**Par publicado nas homologações (29/12 ~19:55 UTC, conferido nas rotas de versão):** Entregas `b09ea059d551` ×
Site `84b06f16773a` (aplicação idêntica a `8d57d1ec`). Falta a certificação hospedada do par com as contas de teste:
preparar cenários em `/hml`, Pix nos dois sentidos, linha do tempo e D01–D05. A HML do Site não tem agendador de
reenvio: um aviso Site → Entregas que falhe fica na fila até o envio manual.
