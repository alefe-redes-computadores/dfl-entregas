# Retentativas: patrimônio de 21/12 (81 capturas) reconciliado em 24/12

Fonte: `Screenshots.zip` anexado pelo proprietário. **Regra do proprietário (24/12):** parte das capturas traz desenhos já superados pela interface atual (por exemplo, os cartões de entrega). Delas vale o comportamento, nunca a aparência: não regredir nenhuma tela por causa deste pacote. Estados: **Implementada** (no código), **Parcial**, **Ausente**, **Futura** (automação do BOT, fora do escopo atual pela própria prancha OI "Bot ONE"). "Implementada" não é certificação: falta conferir na tela e homologar.

| Referência | Estado | Evidência / lacuna |
|---|---|---|
| Pedido de nova tentativa pelo acompanhamento, com texto e localização | Implementada | Site `redelivery.ts`; Entregas `redelivery-request.ts` |
| Cartão da loja com decisão sem cobrança / com taxa / recusa | Implementada | `RedeliveryRequestPanel`; "definir posteriormente" = confirmar agora e propor a taxa antes da saída, com aceite do cliente (24/12) |
| Cartão adaptativo (localização, só referência, só contato) | Implementada (24/12) | cenário nomeado; WhatsApp e ligação no cartão de retorno, sem texto automático |
| Atualização manual (WhatsApp, ligação, outro) | Implementada (24/12) | `CustomerReturnSheet`, `registerCustomerReturn` |
| Propagação do destino atualizado (card, mapas, cópia de rota) | Implementada (24/12) | `destinationPatch`, destino anterior em `destination_history` |
| Histórico unificado das tentativas | Implementada (ampliada 24/12) | detalhe do pedido: tentativas, pedido, decisão, destino |
| Acompanhamento público nos três estados | Implementada no Site | conferir renderizado na homologação |
| Taxa adicional separada do pedido original | Implementada | `redelivery_fee_receipts`, detalhe financeiro |
| Proteção contra duplicidade (venda, estoque, cobrança) | Implementada | retorno não cria pedido; baixa de bebida idempotente |
| Realocação entre motoboys | Implementada (24/12) | confirmação diz o que será atualizado; o cartão das rotas copiadas avisa a mudança |
| Mensagens incrementais / "Copiar atualizações" / rota desatualizada | Implementada (24/12) | `route-updates.ts`; cartão da rota; a referência é a última cópia da rota unificada ou das atualizações |
| Mensagens adaptativas ao cliente (três cenários) | Ausente | texto ao cliente é de autoridade do Guardian ONE |
| Salvar o destino melhorado no cadastro, com autorização | Implementada (24/12) | `LearnedDestinationCard` no detalhe do pedido concluído |
| Reaproveitamento no próximo pedido e inteligência do cliente | Implementada (24/12) | endereço salvo leva localização e referência ao próximo pedido |
| Vincular atualização quando há dois pedidos ativos | Implementada no registro manual (24/12) | a folha diz em qual pedido entra e quais outros seguem abertos; vínculo pelo BOT é Futura |
| Central de notificações "Para resolver / Atividade" | Implementada (24/12) | aba Ações: o alerta de retorno nomeia quem pediu nova tentativa e se chegou localização |
| Recebimento automático de localização pelo BOT | Futura | prancha: preparar contratos, sem implementar |
| Envio automático de rotas, entregas e acertos | Futura | idem |

## O que seguir e o que não copiar (orientação do proprietário, 24/12)
Numeração = ordem por horário das 81 capturas.

| Capturas | Natureza |
|---|---|
| 04–05, 12–14, 16–26, 28–81 (protótipos OI01–OI43, acerto, mensagens, linguagem visual, escopo do BOT) | **Desenhos conceituais a seguir**, sempre no nível visual atual ou acima |
| lado "conceito convencional" da 29; "comportamento inadequado" da 72; "composição inadequada" da 78 | **Contraexemplos**: o que evitar |
| 06, 08, 11 | Capturas do app daquele dia (estado criticado): não são referência |
| 07, 09 | Propostas de cartão de entrega já superadas pelo cartão atual: não regredir |
| 01–03, 10, 15, 27 | Texto de conversa: só contexto |
