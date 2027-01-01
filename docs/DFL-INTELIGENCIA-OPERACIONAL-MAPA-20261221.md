# Inteligência operacional do DFL Entregas — mapa do patrimônio (21/12/2026)

"Ligeiro" é o nome **conceitual** da evolução da inteligência operacional; não existe como identificador no código e a implementação não depende dele. Este mapa audita o que já existe, para evoluir de forma coesa sem criar assistente concorrente, motor redundante ou renomeação em massa.

## Patrimônio GPT
> **Correção (22/12/2026):** a versão anterior afirmava que nenhuma branch `engineering/*` do Entregas tinha trabalho pendente e que `engineering/one-absolute-intelligence-gold` era só do Site. Estava errado: a branch existe no Entregas e tinha 40 commits fora desta. Ela foi convergida em 22/12; ver `docs/ONE-CONVERGENCIA-GPT-20261222.md`. A tabela abaixo vale para as demais 12 branches.

As demais branches `engineering/*` do Entregas (incl. `operational-intelligence-360`, `vii-operational-context`, `vi-relational-reliability-gold`, `gold-operational-closure`) já estão contidas no HEAD desta branch (0 commits à frente). Nada a reconstruir. A branch GPT do **Site** de mesmo nome não está incorporada ao Site e permanece em HOLD.

### Evidência de ancestralidade (`git merge-base --is-ancestor <tip> HEAD`, 21/12/2026)
| Branch | Tip | Ancestral do HEAD | Ancestral de `vii-operational-context` |
|---|---|---|---|
| `engineering/absolute-performance-360-20261211` | `e36d642f` | sim | sim |
| `engineering/experience-performance-360-gold` | `17527c51` | sim | sim |
| `engineering/fin01-release-wiring` | `085c57e0` | sim | sim |
| `engineering/financial-closure-fin01` | `99b2486b` | sim | sim |
| `engineering/gold-experience-closure-360` | `3abb0101` | sim | sim |
| `engineering/gold-operational-closure` | `3a57509c` | sim | sim |
| `engineering/gold-receipt-resolution-unification` | `5b3de21d` | sim | sim |
| `engineering/gold-temporal-viewport-feedback` | `387eaa0f` | sim | sim |
| `engineering/operational-intelligence-360-20261210` | `2da54124` | sim | sim |
| `engineering/systemic-excellence-360-gold-20261209` | `f50f5ba3` | sim | sim |
| `engineering/vi-relational-reliability-gold` | `9dfac5bc` | sim | sim |
| `engineering/vii-operational-context` | `6b047f89` | sim | sim |

### Preservação semântica (verificada, não presumida)
- Nenhum script de teste dos tips foi removido depois (0 `scripts/` apagados em relação a cada tip).
- Dos 483 `test-*/verify-*` presentes nos tips, 387 estão no pré-APK (394 suítes passam no HEAD). Os 96 restantes foram executados isoladamente: 49 passam; 47 falham.
- As 47 falhas foram reexecutadas no tip `vii-operational-context` (worktree descartável): **todas já falhavam lá** (0 casos "passa no tip e falha no HEAD"). Categorias: ~20 exigem Firestore Emulator/laboratório CI descartável (cobertos pelo job `firestore-emulator`), ~20 são verificadores legados por busca de texto de gerações antigas, nunca incluídos no pré-APK, e alguns dependem de caminhos externos. Conclusão: sem regressão semântica atribuível à integração; os contratos vigentes são os do pré-APK.
- Limite: isto prova ausência de regressão nos testes existentes, não cobre comportamento sem teste.

## Capacidades existentes, responsabilidades e sobreposições
| Camada | Módulos | Responsabilidade | Observação |
|---|---|---|---|
| Busca/navegação | `components/assistant/GlobalAssistantPalette.tsx`, `lib/operation/assistant-intent.ts`, `assistant-search-premium.ts`, `assistant-shortcuts.ts`, `search-surface.ts`, `searchR99.ts`, `inbox-command-search.ts`, `stock-search.ts` | Busca 360 somente consulta/navegação, sem leitura remota nem escrita | Três motores de índice por domínio (pedidos/clientes, caixa de entrada, estoque) com contratos próprios; unificar só a apresentação, não os índices |
| Sinal contextual | `components/assistant/ContextualAssistantCard.tsx`, `lib/operation/contextual-signals.ts`, `contextual-orders.ts`, `assistant-signal-priority.ts` | Um único sinal por tela, determinístico | Base para qualquer evolução "contextual" |
| Assistente do dia | `components/home/OperationalAssistant.tsx`, `PreRouteIntelligence.tsx`, `lib/operation/intelligent-route-choice.ts`, `r73-intelligence-pulse.ts` | Insights da home, contexto pré-rota, escolha conservadora de rota | `r73-intelligence-pulse` é nome histórico; manter (contrato testado) |
| Memória operacional | `lib/delivery-intelligence/*` (memória, sequência de rotas, cache), `components/intelligence/EntityOperationalMemory.tsx`, `lib/customer-intelligence.ts`, `lib/operation/neighborhood-intelligence.ts` | Histórico por cliente/motoboy/bairro, projeção em memória | Fonte única para aprendizado de endereço e padrão |
| Painéis | `app/mais/inteligencia`, `app/clientes/inteligencia`, `ReportIntelligencePanel`, `OperationalIntelligencePanel`, `StockPurchaseIntelligencePanel`, `lib/stock-intelligence.ts` | Leitura analítica por área | Conferem com o mesmo vocabulário humano (sem códigos técnicos) |

## Manifestações acrescentadas em 22/12/2026
| Onde | Sinal | Fundamento |
|---|---|---|
| Rota em montagem | pedido pendente no mesmo endereço fora da rota | endereço canônico e dia operacional; só lojas/rotas ainda não iniciadas |
| Ficha do cliente | concentração no fim de semana | mínimo de 6 pedidos concluídos datados e 60% |
| Relatórios (geral) | origem que explica a variação | 10+ pedidos em cada período, variação de 5+ e origem responsável por metade ou mais |

Consideradas e não criadas, por repetir o que a tela já mostra: cartão de diferença de troco no acerto (o bloco de caixa já explica e oferece "Conferir diferença"), percentual de crescimento nos relatórios e agrupamento dentro da mesma rota (a parada já é única).

Ainda não integrado: a busca global como manifestação do Ligeiro, o mesmo conhecimento nos conteúdos compartilhados (ONE SHARE), e sinais de formulários, importação, sincronização, histórico, estados vazios e diagnósticos.

## Lacunas (candidatas da próxima etapa, não implementadas aqui)
- Retentativas de entrega: **etapa seguinte** por determinação do dono; hoje só existe a fila "Retornos à loja".
- Aprendizado de endereço/ponto confirmado e normalização de endereço como serviço único (hoje distribuído entre `neighborhood-intelligence`, `delivery-intelligence` e cadastro).
- Detecção de duplicidade contextual unificada entre cadastro e rotas (99Food já protegido por regra própria).
- Um único ponto de entrada visual para "o que merece atenção agora" (hoje: palette, card contextual e assistente da home convivem sem hierarquia declarada).

## Regra de evolução
Estender os módulos acima por composição; qualquer novo sinal entra em `contextual-signals.ts` ou `delivery-intelligence`; nenhuma gravação, leitura remota nem mensagem real a partir de inteligência sem decisão explícita do proprietário.

## Evolução nativa (22/12/2026, segunda leva)

| Onde | Como ficou |
|---|---|
| Acerto, conferência de caixa | o próprio bloco mostra fundo, troco, excedente, a leitura do Ligeiro e a ação |
| Relatórios, pedidos concluídos | a origem da variação passou para dentro do indicador |
| Cliente, identificação | o padrão de fim de semana passou para dentro do cartão do cliente |
| Busca global | apresenta-se como Ligeiro e abre com o que pede atenção (troco, retornos, estoque), pelo mesmo motor; a capacidade de busca é a mesma |
| Acerto compartilhado (mensagem e imagem) | dizem o mesmo fato da tela quando o troco passa do fundo |

Cor por área: `components/assistant/domain-identity.ts`.

Ainda não integrado: formulários, importações, notificações, sincronização, histórico, estados vazios e diagnósticos. Relatórios e clientes não têm conteúdo compartilhável próprio. Saída de rota já leva o troco no checklist compartilhado.

## Terceira leva (22/12/2026)

| Onde | O que o Ligeiro faz |
|---|---|
| Novo pedido, endereço | avisa pedido em aberto no mesmo endereço e data; não bloqueia |
| Busca e central de alertas | caixa a conferir por motoboy, pela mesma projeção do acerto (`changeFundExcess`) |
| Rota nova sem motoboy | estado vazio passa a oferecer o cadastro |

Avaliado sem nova manifestação: sincronização e recuperação (a fila e a reconexão já explicam estado e ação), importação (duplicidade já é detectada pela identidade de importação), diagnósticos (superfície técnica do dono) e histórico de cliente (coberto na ficha).
Ainda não integrado: demais formulários (edição de pedido, estoque, clientes) e os estados vazios sem próximo passo fora da criação de rota.

## Descoberta Muse L01–L28 (22/12/2026)

Texto integral em `ONE-LIGEIRO-DESCOBERTA-MUSE-L01-L28.md`. Não é homologação. A classificação abaixo vem de busca e leitura no código, não de validação na candidata; "Inédita" significa que não localizei equivalente.

| Oportunidade | Classificação | Situação |
|---|---|---|
| L01 pedido parado por idade | Implementado em parte (22/12) | Sem rota há 20 min ou mais, sem teto de 12h (há N dias), incluindo pedidos do Site a partir do aceite e agendados vencidos. Demais estados não têm carimbo de transição confiável. A busca mostra os pendentes sem rota primeiro e atende "sem rota" |
| L02 triagem de importações | Implementado em parte (22/12) | Caixa ordenada por risco: repetido, sem endereço, outro campo, pronto. O motivo já aparece no cartão do rascunho |
| L03 nova tentativa guiada | Reservada | Patrimônio obrigatório da frente de retentativas, no momento que o Guardian determinar. Motivos de tentativa já existem |
| L04 risco antes da saída | Implementado (22/12) | Um fato relevante basta: tentativa frustrada no mesmo destino (até 90 dias, sem entrega concluída depois) ou localização aproximada; falta de telefone só agrava. Destino = endereço + unidade; ordenado por gravidade |
| L05 custo de inserção na rota | Depende de contrato | Precisa de coordenada confiável e do provedor de distância na escolha da rota |
| L06 sair ou esperar | Implementado (22/12) | Na conferência de saída: pedidos da rota com preparo iniciado e sem pronto, pedidos sem rota no mesmo bairro e espera do mais antigo. Só fatos; não recomenda nem prevê horário |
| L07 sequência de preparação | Implementado em parte (22/12) | Central: preparo iniciado sem pronto, primeiro quem a rota espera, depois o mais antigo. Sem tempo estimado; depende do registro de início do preparo |
| L08 carga por motoboy | Implementado em parte (esta rodada) | Rotas abertas e pedidos por pessoa na rota nova. Sem caixa e sem sugestão automática |
| L09 mesma visita | Parcial (já existia) | Mesmo endereço fora da rota e agrupamento de paradas. Condomínio com apartamentos distintos depende de visita N:1 |
| L10 conferência por risco | Implementado (22/12) | Itens que pedem atenção (bebida não identificada, troco a cobrir, endereço ou código ausente) sobem; marcar não reordena |
| L11 divergência do acerto | Implementado em parte (22/12) | No troco acima do fundo, lista os pedidos que pediram troco quando a soma fecha com o acerto; senão não sugere causa |
| L12 troco por parada | Implementado em parte (22/12) | Usa a sequência canônica de paradas (order_index). Denominações dependem de declaração do operador |
| L13 fila de Pix por risco | Implementado (22/12) | Fila ordenada e motivo também na ficha de cada pedido |
| L14 caixa por certeza | Parcial (já existia) | Acerto separa declarado e pendente. Visão de turno em camadas não feita; confirmado bancário exige Finance |
| L15 fechamento de turno | Implementado em parte (22/12) | Nos acertos: pedidos sem rota, rotas abertas e registros sem confirmação, nessa ordem, só quando existem. Sem fechamento formal de turno nem caixa da loja |
| L16 ruptura projetada | Implementado em parte (22/12) | Previsão por dias; a busca antecipa a reposição quando o consumo registrado alcança o mínimo antes do prazo cadastrado. Falta a projeção dentro do turno |
| L17 taxa e remuneração | Depende de dado | A taxa cobrada do cliente só é registrada nos pedidos do Site; comparar agora deixaria resíduo falso |
| L18 custo por entrega | Depende de parâmetro | R$/km a declarar pelo proprietário |
| L19 compra por fornecedor | Existente | Lista por fornecedor na previsão; o plano mostra a última compra recebida (preço, unidade, fornecedor, data) |
| L20 adiantamento fora do padrão | Implementado (22/12) | Aviso no formulário com três ou mais adiantamentos anteriores e valor a partir do dobro da mediana; não bloqueia |
| L21 sincronização legível | Implementado em parte (esta rodada) | Lista tipo, hora e estado do que falta confirmar. Não afirma que nada se perdeu: o diário guarda só metadados e não é fila de reenvio |
| L22 memória do endereço | Parcial (já existia) | Observações de relacionamento por ID. Sem selo de confiança por proveniência |
| L23 contato proativo | Parcial (já existia) | Central de mensagens por pedido. Sugestão por silêncio não feita |
| L24 divergência Site × Entregas | Implementado em parte (22/12) | Ficha do pedido explica revisão do Site em andamento e conclusão ainda não confirmada (a conferência de saída já explicava a revisão). Linha do tempo comparada exige leitura de eventos do Site |
| L25 vazios com diagnóstico | Implementado em parte (22/12) | Pedidos: diz se há registros na data fora dos filtros ou nenhum lançamento; sincronização já distinta |
| L26 erro de campo antes de salvar | Implementado (22/12) | Auditoria de endereço no formulário; referência digitada junto da rua vai para a observação com um toque. Unidade (apartamento, bloco, casa, portão, interfone, portaria) permanece no endereço |
| L27 saúde do link | Depende de contrato | Não localizei contagem de abertura do link |
| L28 contexto Bão e Ligeiro | Depende de contrato | Envelope tipado a definir com o Site |
