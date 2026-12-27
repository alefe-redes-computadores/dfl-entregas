# Comunicação — inventário e estado (CM01, 27/12/2026)

Classificação por requisito. "Aguardando certificação" = verificado só por teste local, sem homologação independente.

| Mensagem | Onde é composta | Estado |
|---|---|---|
| Acerto da diária (texto e imagem) | `lib/operation/settlement-message.ts`, `app/motoboys/acerto` | refeito; aguardando certificação |
| Entrega e parada para o motoboy | `lib/whatsapp.ts` (`deliveryMessageText`) | revisado: link de mapa compacto; aguardando certificação |
| Rota: resumo, conferência, dinheiro | `lib/whatsapp.ts` (`generateRouteMessages`) | caixa sem linhas zeradas; aguardando certificação |
| Dinheiro da rota (cópia rápida) | `lib/route-change-plan.ts` | enxuto; aguardando certificação |
| Atualização de rota | `lib/operation/route-updates.ts` | já curto; sem mudança |
| Aviso "saiu para entrega" manual | `lib/whatsapp.ts` (`generateClientDispatchUrl`) | sem promessa de prazo |
| Ordem e registro de coleta (Rota 0) | `lib/operation/stock-freight.ts` | já segue seções curtas; sem mudança |
| Automáticas: recebido, preparo, pronto, saiu, entregue, cancelado | BOT `dfl-messaging-worker` v97 | composição e textos curtos PREPARADOS em `docs/integration/bot-composicao/`; publicação depende de autorização do dono |
| Cancelamento | BOT | mostra o motivo público; consequências (estorno etc.) não vêm no evento, por isso não são afirmadas |
| Retentativa | BOT e Entregas | textos aprovados pertencem à frente de retentativas; sem mudança nesta rodada |
| Site: confirmação no checkout | repositório do Site (outra sessão) | não alterado aqui; a sessão do Site não recebeu o mandato |
| Compras/estoque e relatórios compartilhados | painéis de estoque, `PerformanceModals`, `route-performance.ts` | não revisado nesta rodada |

Renderização real no WhatsApp não foi verificada (sem envio real); a conferência é do texto gerado pelos compositores.
