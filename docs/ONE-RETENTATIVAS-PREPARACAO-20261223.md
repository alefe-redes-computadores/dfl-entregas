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

Perguntas anteriores ao proprietário: respondidas em D01–D04 (abaixo).

## Confronto com o adendo cumulativo de 23/12 (R01–R04)
Recebidos os documentos 00–09 (o próprio pacote se declara não liberado para execução) e as 81 capturas, iguais por SHA-256 ao índice de 21/12. Leitura estática em `e8443c8b`; nada abaixo foi executado.

| Pedido do pacote | No código hoje |
|---|---|
| R03: leitura do link reutilizável, vários aparelhos (contrato 05) | **Contrário.** O link abre uma única sessão (`exchangeToken`, `single_use_v1`, R255); a sessão dura no máximo 30 min. Quem abrir primeiro (inclusive o operador) consome o link. |
| R03: gerar outro link sem invalidar o anterior | Não existe. Há um grant por pedido; `issueGrant` responde `already_active` até haver revogação. |
| R03: validade pelo ciclo de vida do pedido | Prazo fixo pedido na emissão (automático 45/90 min, manual 90, limite 1440). Nenhum caminho muda o status ao vencer, então reemitir depois do vencimento também exige revogar antes. |
| R02: cliente pede retorno (link ou WhatsApp) e operador confirma, ajusta ou rejeita | Não encontrei por busca no Entregas. Capturas #13–#20 e #40–#42 são a referência. |
| R04: localização e referência enviadas pelo cliente, com seleção quando há vários pedidos | Não encontrei por busca no Entregas (a geolocalização existente é a do aparelho do operador). Capturas #21–#23 e #46–#50. |

R03 é mudança deliberada de um contrato de segurança: o mandato do proprietário pede leitura reutilizável, então o redesenho separa leitura (reutilizável, escopo de um pedido) de ações (pedir retorno, enviar localização) e benefícios, com revogação e limite de abuso mantidos. A janela após a entrega segue sem definição (ver o fim desta seção).

Em aberto, sem bloquear a preparação: por quanto tempo o acompanhamento continua abrindo após a entrega (até lá, mantém-se o comportamento atual).

Fontes listadas no `SHA256SUMS` e ainda não recebidas: pareceres de auditoria de 23/12 (Entregas e Site), BA01–BA28, Mapa de momentos do Bão, Documento consolidado, R9-RELATORIOS e Prompt de links.

## Decisões do proprietário (23/12, documento "Absolute Commercial & Operational Convergence")
- **D01 cobrança:** gratuita por padrão; o operador pode cobrar caso a caso, com aceite do cliente antes da nova saída. Nunca automática, nunca altera o valor original, nunca duplica; remuneração do motoboy independente.
- **D02 solicitação:** o cliente pede pelo acompanhamento; a loja confirma antes de qualquer promessa; observações, referência e localização atualizáveis, com histórico.
- **D03 comunicação:** automática como objetivo, manual como contingência; habilitação automática só após homologação independente.
- **D04 encerramento:** decisão humana, com tratamento financeiro registrado; nada automático em pedido pago; reembolso nunca presumido.

A implementação continua aguardando a coordenação do Guardian.

## O que reaproveitar e o que é realmente novo (leitura de código em `642ce0a5` e Site `3b5d7ea`)
| Decisão | Reaproveitar | Lacuna |
|---|---|---|
| D01 | Ids financeiros determinísticos; Central e confirmação manual de Pix como padrão | A revisão comercial do Site **não serve**: só aceita itens em "Em Produção"/"Pronto", recusa após falha e recusa taxa maior (`REVISION_BENEFIT_REVIEW`). A cobrança precisa de registro próprio |
| D02 | `delivery_attempts`, `return_to_store`, `entregas/retornos`, outbox e recibos dos dois lados, correção de contato | Não há canal do cliente para pedir; pedido manual depende antes do link reutilizável (hoje uma sessão só) |
| D03 | Intenções, Central, recuperação e reenvio existentes; `DFL_MESSAGING_R11_APPROVED_EVENTS` | Chaves por tentativa e supressão do aviso superado |
| D04 | Guardas contra pedido pago/concluído; projeção de pendências | "Remover da operação" **não serve**: não confere pagamento e o acompanhamento passa a dizer "cancelado" (sonda) |

## Identidades e estados propostos
| Registro | Chave | Estados | Regra |
|---|---|---|---|
| Ocorrência/tentativa | `attempt.id` | registrada | imutável; histórico não define o estado atual |
| Solicitação de retorno | `delivery + attempt.id` | pedida → confirmada / ajustada / recusada / retirada / superada | uma aberta por tentativa; repetir o toque devolve a mesma |
| Nova visita | `attempt.id + rota + saída` | planejada → na rua → concluída / nova tentativa | o relógio da visita é o que tira da falha |
| Cobrança adicional | `redelivery-fee:{delivery}:{attempt.id}` | proposta → aceita → a receber → recebida / dispensada / cancelada | fora do total original; sem aceite não há valor a receber |
| Comunicação | `redelivery:{tipo}:{delivery}:{attempt.id}` | pendente → enviada / superada | estado mais novo supera o aviso pendente antigo |
| Encerramento sem entrega | `delivery` | nada pago / reembolso pendente / reembolsado / valor mantido por acordo | ato humano com motivo; distinto de cancelamento e de dispensa |

Estado público: cancelado > entregue > nova visita na rua > solicitação confirmada > solicitação recebida > ocorrência sem pedido > fluxo normal. O Bão (`describeBaoOrders`) precisa consultar a mesma ordem; hoje responde só pelo estado comercial.

Remuneração: nenhuma regra nova. Cada ida física é paga uma vez pelas regras atuais; a reentrega concluída não pode ser marcada também como "retorno físico" (resíduo T4).

Ligeiro, pendências a apontar: devolvido sem decisão, solicitação sem resposta, cobrança aceita não recebida, pedido pago sem entrega, reembolso pendente.

## Compatibilidade entre versões
| Situação | Efeito | Proteção |
|---|---|---|
| Site novo envia `order.redelivery_requested` a Entregas atual | Recusado na validação (sonda) | Site só mostra o botão com capacidade declarada |
| APK antigo com cobrança adicional aceita | Cobraria só o valor original (inferência: não conhece o campo) | Publicar o APK que recebe a cobrança antes de permitir propô-la |
| APK antigo conclui pedido com solicitação aberta | Solicitação ficaria órfã (inferência) | Servidor trata conclusão como "superada" |
| Emitir `delivery.failed` a Site sem retomada | Fica preso em "precisa de atenção" (laboratório do Site) | Passo 2 antes do 3 |

## Sequência de implantação e volta atrás
| # | Publica | Voltar atrás |
|---|---|---|
| 0 | Link reutilizável, leitura separada de ações (Entregas) | chave; volta à sessão única |
| 1 | Devolvido fora da fila, sem `next_stop`/posição; acompanhamento sai de `delivery_issue` no reenvio | reverter |
| 2 | Site sai da falha pela identidade da nova visita; Bão considera a ocorrência | reverter com o passo 3 desligado |
| 3 | Entregas emite `delivery.failed`, atrás de chave | desligar a chave |
| 4 | Solicitação do cliente: Entregas recebe, depois o Site mostra | esconder a ação; pedidos já feitos permanecem |
| 5 | Cobrança opcional: APK e acerto primeiro, aceite depois | desligar a proposta; cobranças aceitas seguem a receber |
| 6 | Encerramento sem entrega e pendências do Ligeiro | reverter a ação; registros preservados |
| 7 | Mensagens automáticas, após homologação independente | desligar a chave; envio manual continua |

## Ensaio do passo 1 (cópia isolada; NÃO aplicado à aplicação)
Patch: `docs/ONE-RETENTATIVAS-ENSAIO-PASSO1.patch` (4 arquivos de produto e `scripts/test-redelivery-step1.cjs`). Aplicar com `git apply` quando o Guardian autorizar.
- Devolvido sai da fila (acompanhamento local, reconciliador e autoridade de posição), sem `out_for_delivery`, `next_stop` nem posição; a lista de pendentes não muda, para a parada seguinte não achar que a anterior foi concluída.
- Tentativa superada (devolvido reinserido, ou outra rota) deixa de forçar `delivery_issue`. Sem devolução e na mesma rota, continua valendo.
- Resultado na cópia: tipos sem erro e gate local com 416 suítes sem erro; o teste novo passou à parte (ainda não registrado no gate). Sem emulador com os dois aplicativos e sem aparelho.
- Limite: o Site mantém o último estado do devolvido até o passo 3; nada novo é emitido sobre ele.

## Contrato de retomada combinado com o Site (23/12)
`delivery.failed` com `payload.attemptId`; saída ou atribuição retomada com `payload.afterAttemptId` e `occurred_at` ≥ reinserção. Ajustes aceitos pelo Site (registro dele em `0701b12`; o passo 2 ensaiado lá, não aplicado, exige `afterAttemptId` para sair da falha):
1. O Entregas não grava o instante da reinserção: persistir `redispatch {after_attempt_id, at}` nos dois pontos que zeram `return_to_store`. APK antigo não grava, então o passo 3 só liga depois do APK novo.
2. `afterAttemptId` precisa entrar na identidade do `out_for_delivery` (hoje entrega + rota + início), senão a volta à mesma rota repete o `event_id`.
3. Emitir `delivery.failed` somente quando houver devolução à loja.

Também combinado: `delivery.failed` usa a hora da tentativa; `afterAttemptId` entra na identidade só quando houver tentativa (não reemite os eventos atuais) e **continua sendo enviado com a emissão de falha desligada**, para a volta atrás não prender pedidos; rota apenas atribuída não limpa a falha.
No Site, o cliente com conta pede e aceita por rota de servidor com o token do dono do pedido; o convidado, com `orderId` + `trackingKey`; o aceite leva valor e versão. O link público segue somente leitura; o canal de pedidos manuais/WhatsApp é do Entregas. O Bão lerá o mesmo registro de Meus pedidos.

## Pacote R1: o que acrescenta ao lado Entregas
Fonte: registro da sessão do Site (`e7051fb`, "Quarta rodada"), que informa ter recebido e conferido as três partes. A este chat chegou só o ZIP das capturas; não reli as fontes que faltavam aqui.
- Pedido de retorno também por WhatsApp e registro manual do que veio por ligação; disponibilidade, motivo, referência e localização opcionais.
- Operador confirma, ajusta ou rejeita. Taxa: sem cobrança, cobrar ou definir depois (indefinida não confirma).
- Cliente com mais de um pedido ativo escolhe o pedido. Mensagem conforme origem e dados recebidos; "copiada" não é "enviada"; aviso ao motoboy sem automatizar.
- Prazo do link após entrega ou encerramento segue em aberto para o dono; recomendação do Site: até 48 h, só leitura, com revogação manual (nossa única pergunta aberta, agora com proposta).

Conferido aqui por leitura do código, sem teste novo:
- Estoque: a baixa de bebidas só vale para pedido concluído e é calculada pela diferença contra o já lançado por pedido e produto (`lib/stock-beverage-auto.ts`); retentativa não baixa de novo.
- Conclusão acidental: já há "desfazer baixa" (`completed: false`), que remove `completed_at` e reverte o estoque automático. Efeito sobre pagamento e diária na correção ou na realocação **não foi conferido**.
