# Inteligência operacional do DFL Entregas — mapa do patrimônio (21/12/2026)

"Ligeiro" é o nome **conceitual** da evolução da inteligência operacional; não existe como identificador no código e a implementação não depende dele. Este mapa audita o que já existe, para evoluir de forma coesa sem criar assistente concorrente, motor redundante ou renomeação em massa.

## Patrimônio GPT
Todas as branches `engineering/*` do Entregas (incl. `operational-intelligence-360`, `vii-operational-context`, `vi-relational-reliability-gold`, `gold-operational-closure`) já estão contidas no HEAD desta branch (0 commits à frente). Nada a reconstruir. A branch GPT do **Site** (`engineering/one-absolute-intelligence-gold`) cobre comércio/Bão/Pix/outbox; seu mapa está no repositório do Site e permanece em HOLD.

## Capacidades existentes, responsabilidades e sobreposições
| Camada | Módulos | Responsabilidade | Observação |
|---|---|---|---|
| Busca/navegação | `components/assistant/GlobalAssistantPalette.tsx`, `lib/operation/assistant-intent.ts`, `assistant-search-premium.ts`, `assistant-shortcuts.ts`, `search-surface.ts`, `searchR99.ts`, `inbox-command-search.ts`, `stock-search.ts` | Busca 360 somente consulta/navegação, sem leitura remota nem escrita | Três motores de índice por domínio (pedidos/clientes, caixa de entrada, estoque) com contratos próprios; unificar só a apresentação, não os índices |
| Sinal contextual | `components/assistant/ContextualAssistantCard.tsx`, `lib/operation/contextual-signals.ts`, `contextual-orders.ts`, `assistant-signal-priority.ts` | Um único sinal por tela, determinístico | Base para qualquer evolução "contextual" |
| Assistente do dia | `components/home/OperationalAssistant.tsx`, `PreRouteIntelligence.tsx`, `lib/operation/intelligent-route-choice.ts`, `r73-intelligence-pulse.ts` | Insights da home, contexto pré-rota, escolha conservadora de rota | `r73-intelligence-pulse` é nome histórico; manter (contrato testado) |
| Memória operacional | `lib/delivery-intelligence/*` (memória, sequência de rotas, cache), `components/intelligence/EntityOperationalMemory.tsx`, `lib/customer-intelligence.ts`, `lib/operation/neighborhood-intelligence.ts` | Histórico por cliente/motoboy/bairro, projeção em memória | Fonte única para aprendizado de endereço e padrão |
| Painéis | `app/mais/inteligencia`, `app/clientes/inteligencia`, `ReportIntelligencePanel`, `OperationalIntelligencePanel`, `StockPurchaseIntelligencePanel`, `lib/stock-intelligence.ts` | Leitura analítica por área | Conferem com o mesmo vocabulário humano (sem códigos técnicos) |

## Lacunas (candidatas da próxima etapa, não implementadas aqui)
- Retentativas de entrega: **etapa seguinte** por determinação do dono; hoje só existe a fila "Retornos à loja".
- Aprendizado de endereço/ponto confirmado e normalização de endereço como serviço único (hoje distribuído entre `neighborhood-intelligence`, `delivery-intelligence` e cadastro).
- Detecção de duplicidade contextual unificada entre cadastro e rotas (99Food já protegido por regra própria).
- Um único ponto de entrada visual para "o que merece atenção agora" (hoje: palette, card contextual e assistente da home convivem sem hierarquia declarada).

## Regra de evolução
Estender os módulos acima por composição; qualquer novo sinal entra em `contextual-signals.ts` ou `delivery-intelligence`; nenhuma gravação, leitura remota nem mensagem real a partir de inteligência sem decisão explícita do proprietário.
