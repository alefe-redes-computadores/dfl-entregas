# Retentativas de entrega · preparação (23/12/2026)

Somente preparação. A implementação aguarda a reconciliação dos pareceres pelo Guardian. Nenhuma superfície em homologação foi alterada.
Base lida: Entregas `3cd0cfe3`; Site `claude/lucid-bell-5r2q6o` (`9341de28`). Sonda: `node scripts/lab-one-redelivery-probe.cjs`.
Requisito-base: Adendo de nova tentativa e L03 (`ONE-LIGEIRO-DESCOBERTA-MUSE-L01-L28.md`).

"Retentativa" aqui é a nova tentativa de ENTREGA. Reenvio de mensagem (`messaging/retryPolicy`) e de criação de pedido (`checkoutAttemptFence`, `delivery-creation-recovery`) são outras coisas e não devem ser misturados.

## Já existe (reaproveitar, não reconstruir)
| Capacidade | Onde |
|---|---|
| Registro da tentativa (motivo, observação, id, rota, motoboy, data), histórico até 50 | `lib/delivery-attempts.ts`, `DeliveryCard.saveAttempt` |
| Retorno à loja e fila para replanejar | `lib/operation/return-to-store.ts`, `app/entregas/retornos` |
| Guarda de concorrência contra o servidor | `lib/operation/remoteOperationGuards.ts` |
| Segunda visita física confirmada | `lib/delivery-return-visits.ts` |
| Tarifa de retorno com id financeiro determinístico | `motoboy-redelivery-policy`, `motoboy-redelivery-authorization` |
| Exclusão do retornado nos avisos manuais de primeira/próxima parada | `manualFirstStopPolicy`, `manualNextStopPolicy` |
| `delivery.failed`: tipo, inbox, projeção, tela e intenção de aviso no Site | contratos dos dois lados, `reversePersistence`, `deliveryTracking` (entra em falha, mas a retomada não está pronta) |

O GPT ONE já está convergido nesta branch (`ONE-CONVERGENCIA-GPT-20261222.md`); não há motor de retentativa próprio nele a absorver.

## Resíduos confirmados (o mesmo código está na `main`)
| # | Resíduo | Evidência |
|---|---|---|
| T1 | O Entregas nunca emite `delivery.failed`. O Site consome, mas não sabe retomar (abaixo). | Nenhum produtor em `lib/`, `app/`, `store/`; só listas e tipos |
| T2 | Pedido devolvido à loja continua contando como parada pendente: o devolvido aparece como próximo e o seguinte vê 1 parada à frente. | Sonda: `nextStop: true` no devolvido, `stopsAhead: 1` no outro. `reverse-events`, `route-stops` e `reverseReconciler` não leem `return_to_store` |
| T3 | Reenviado em nova rota já iniciada, o acompanhamento público segue em `delivery_issue` até a conclusão. | Sonda; `gate1/core.statusFromSnapshot` testa tentativas antes da saída |
| T4 | A mesma tentativa entra na contagem de visitas da diária e habilita a prévia de tarifa de retorno. Se a reentrega concluída também for marcada como "retorno físico", a mesma ida pode ser paga duas vezes (risco, depende de como se opera). | Sonda; `motoboy-analytics` (`physicalDeliveryCount`), `acerto` (`redelivery_visits`) |

## Contrato proposto Site × Entregas (a validar com o executor do Site)
- Identidade: `event_id` de falha derivado de `deliveryId` + `attempt.id`; repetição e duplo toque não geram segundo evento.
- Falha: `delivery.failed` com `routeId` da tentativa e `failedReason` em código fechado (sem a observação livre, que é interna).
- Redespacho: o novo `delivery.out_for_delivery` precisa de `occurred_at` posterior à falha. Hoje usa o início da rota; ao reinserir numa rota que saiu antes da falha, o Site manteria "atenção".
- Retornado: fora de `stopsAhead`/`next_stop` até ser reinserido.
- Pagamento: tentativa não muda estado de pagamento, cobrança nem conclusão.
- Comunicação: no Site, `delivery.failed` cria intenção de aviso; o envio só ocorre se o evento estiver em `DFL_MESSAGING_R11_APPROVED_EVENTS` (valor de produção não conferido). Manter fora até haver política (Guardian ONE é dono dos textos e do envio).
- Recuperação: evento gerado pelo reconciliador a partir do dado persistido, para sobreviver a app fechado; reprocessamento com `recoveryReplay` não avisa.

## Retomada no Site (resposta do executor do Site, 23/12; laboratório dele sobre `8077f4a`, registro em `21948f0`)
- Sem autoridade de posição, só um evento posterior à falha limpa o estado; a saída da mesma rota perde.
- Com autoridade de posição (`DFL_TRACKING_POSITION_REVISION_V1=1`), nada limpa até `delivery.completed`, nem rota nova.
- Logo, **não emitir `delivery.failed` antes de o Site aprender a retomada**, ligada à identidade e ao horário da nova visita.

## Ordem sugerida
1. T2 e T3, só no Entregas, sem contrato novo, com testes de comportamento.
2. Retomada no Site e só então T1.
3. T4 depois da decisão abaixo; L03 (prévia guiada) sobre essa regra.

Complemento do executor do Site (23/12, registro em `3b5d7ea`), conferido aqui por leitura de `reverseReconciler`: o devolvido segue pendente, então o passo 1 também precisa suprimir `next_stop` e `position_changed` dele, inclusive na autoridade de posição; um `next_stop` mais novo apagaria um `delivery.failed` no Site e hoje pode disparar "você é o próximo". No passo 3, saída nova em rota que já estava na rua tem `occurred_at` anterior à falha e é recusada: a retomada precisa da identidade e do horário da visita nova.

## Decisões que dependem do proprietário
1. Como se paga a nova ida: a tentativa conta na diária, a reentrega conta de novo, e quando se aplica a tarifa de retorno.
2. O cliente é avisado quando a tentativa falha? Em quais motivos?
3. Há cobrança adicional de nova entrega? Padrão atual, mantido: não há.

## Confronto com o adendo cumulativo de 23/12 (R01–R04)
Recebidos os documentos 00–09 (o próprio pacote se declara não liberado para execução) e as 81 capturas, iguais por SHA-256 ao índice de 21/12. Leitura estática em `e8443c8b`; nada abaixo foi executado.

| Pedido do pacote | No código hoje |
|---|---|
| R03: leitura do link reutilizável, vários aparelhos (contrato 05) | **Contrário.** O link abre uma única sessão (`exchangeToken`, `single_use_v1`, R255); a sessão dura no máximo 30 min. Quem abrir primeiro (inclusive o operador) consome o link. |
| R03: gerar outro link sem invalidar o anterior | Não existe. Há um grant por pedido; `issueGrant` responde `already_active` até haver revogação. |
| R03: validade pelo ciclo de vida do pedido | Prazo fixo pedido na emissão (automático 45/90 min, manual 90, limite 1440). Nenhum caminho muda o status ao vencer, então reemitir depois do vencimento também exige revogar antes. |
| R02: cliente pede retorno (link ou WhatsApp) e operador confirma, ajusta ou rejeita | Não encontrei por busca no Entregas. Capturas #13–#20 e #40–#42 são a referência. |
| R04: localização e referência enviadas pelo cliente, com seleção quando há vários pedidos | Não encontrei por busca no Entregas (a geolocalização existente é a do aparelho do operador). Capturas #21–#23 e #46–#50. |

R03 é mudança deliberada de um contrato de segurança: o mandato do proprietário pede leitura reutilizável, então o redesenho separa leitura (reutilizável, escopo de um pedido) de ações (pedir retorno, enviar localização) e benefícios, com revogação e limite de abuso mantidos. A janela após a entrega segue sem definição (decisão 4, abaixo).

4. Por quanto tempo o acompanhamento continua abrindo depois da entrega concluída?

Fontes listadas no `SHA256SUMS` e ainda não recebidas: pareceres de auditoria de 23/12 (Entregas e Site), BA01–BA28, Mapa de momentos do Bão, Documento consolidado, R9-RELATORIOS e Prompt de links.
