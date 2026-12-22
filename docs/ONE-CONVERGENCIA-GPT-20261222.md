# Convergência com `engineering/one-absolute-intelligence-gold` (22/12/2026)

Origem: tip `dcfc7b8f`, 40 commits, 69 arquivos. Destino: `claude/epic-fermat-is4y8s` (PR #33). Merge com reconciliação manual dos cinco conflitos. As outras 12 branches `engineering/*` já estavam contidas (0 commits à frente, conferido em 22/12).

Legenda: **JÁ** incorporado antes · **EQUIV** equivalente funcional comprovado · **AGORA** incorporado nesta rodada · **PEND** pendente · **SITE** código incorporado no Entregas, só opera com o lado Site · **SUP** substituído por solução superior.

| Capacidade GPT | Estado | Evidência / observação |
|---|---|---|
| Custo efetivo com frete por fornecedor, preço na unidade exibida, rejeição de custo inválido ("Ligeiro" de estoque) | AGORA | `test-one-stock-convergence` |
| Passo fracionado na movimentação conforme a unidade | AGORA | `test-one-operational-convergence` |
| Baixa de bebida pela composição vinculada, corte por instante, recibos preservados | AGORA | `test-one-preparation-domain` |
| Retomada contextual do estoque (entrada nova limpa, retorno restaura) | AGORA | R234 evoluído |
| Conferência de saída única e contextual, recibos por tarefa, conferência parcial gravada | AGORA | R266, DV35, gate visual de cozinha |
| Lembrança local de conferência (nossa, DV35) | SUP | Recibo gravado na rota vale entre aparelhos; os cenários DV35 passaram a cobrá-lo |
| Imagem da rota: bebidas somadas por unidade, pagamento dividido, "pela plataforma", motoboy a definir | AGORA | Layout vigente mantido; conteúdo do GPT integrado |
| Mensagens do motoboy sem separadores decorativos; rótulo de cobrança | AGORA | R288, V85 |
| Imagem e texto de acerto da GPT | SUP | Mantida a versão vigente ("prévia nunca declara quitado") |
| Painel único do Site na Loja; histórico do Site dentro dele | AGORA | R282 evoluído |
| Frete inválido não autoriza lançamento de compra | AGORA | `test-r85-stock-freight` |
| Recibo de evento ligado ao conteúdo, colisão e reenvio | AGORA | `test-one-order-roundtrip` (dublês de transação) |
| Relay reverso exige ACK explícito do pedido | SITE | `test-one-reverse-relay` (dublês); Site precisa devolver o ACK |
| Revisão de preparo/cozinha com confirmação atômica | SITE | Só aparece quando o Site envia revisão de composição |
| Fence de revisão comercial (`/api/integration/commercial-revision-fence`) | SITE | Lado Site existe apenas na branch GPT do Site, não na `main` |
| Produtor de Pix real e integração com Finance | SITE | Depende de Site e Finance |
| Revisão de posição do rastreio e prova HTTP/Firestore real | SITE / PEND | `test-one-real-tracking` exige três repositórios e emulador; não executado aqui |
| Workflow `one-isolated-stock.yml` | PEND | Dispara só na branch GPT; os cenários sem dependência externa entraram no pré-APK |
| Assistente/Busca 360 | EQUIV | Os 40 commits exclusivos só tocam esses componentes no commit de reconciliação `f5cbbe65`; a diferença para a `main` vem da PR #33 (arredondamentos e alerta de troco/Pix). Em uso: `GlobalAssistantPalette` (cabeçalho), `OperationalAssistant` (Loja), `OperationalCommandCenter` (painel e notificações); `OperationalIntelligencePanel` é componente da Loja. Ancestralidade não certifica o comportamento: a certificação é a dos laboratórios e da homologação |

## Efeito a homologar
Alterações de pedidos do Site são transacionais (proteção contra sobrescrever uma revisão comercial). Para não regredir o Local First, marcas que não liberam nem sobrescrevem nada seguem sem conexão: urgência, código de confirmação e itens do preparo (`lib/operation/siteLocalFirst.ts`, `test-one-site-local-first`). Valor, itens, pagamento, rota, prontidão, saída e conclusão continuam exigindo leitura remota. Homologar: marcar sem rede, reconectar e conferir com o Site; durante uma revisão, a marca feita sem rede pode subir depois, sem dispensar a nova conferência.

## Contrapartes do Entregas diante do Site atual (conferido em 22/12, `main` do Site `9bea23c`)

| Contrato | Com o Site atual | Falta no Site |
|---|---|---|
| Eventos Entregas→Site | Os tipos emitidos existem no Site, exceto `delivery.preparation_review_acknowledged` | Aceitar o evento |
| `preparation_review_acknowledged` | Não é emitido: exige `commercialRevisionRef`, que só o Site envia | Enviar a revisão de composição e aceitar a confirmação |
| Relay reverso | Aceita o ACK explícito atual (`ok` + `accepted`), com ou sem `x-dfl-event-id`; resposta ambígua não conta como enviada | Nada para operar |
| Fence de revisão comercial | Endpoint do Entregas fica sem chamador | Chamar o endpoint |
| Pix real | Nenhuma confirmação é simulada | Produtor do evento |

Não há pendência independente do lado Entregas nesses contratos. Comportamento real de ponta a ponta (rastreio, Pix, revisão) continua por homologar com os dois lados.

## Reconciliação com a PR #188 do Site (`8877523c`, lida em 22/12)

Substitui a tabela anterior onde ela citava a `main` do Site.

| Contrato | Site na PR #188 | Entregas | Prova |
|---|---|---|---|
| Trava de revisão comercial | `sendRevisionFence` chama o endpoint pela revisão do Admin | Endpoint reserva, libera e recusa | `test-one-revision-fence`: cliente real do Site quando o repositório está ao lado; no CI, só o lado Entregas |
| `preparation_review_acknowledged` | Tipo aceito e persistido | Emitido quando há revisão | Par completo ainda só em `test-one-real-tracking` (não executado) |
| Assinatura nos dois sentidos | Site envia ISO com `sha256=`; recebe milissegundos sem prefixo | Espelhado | Conferido no código; a trava exercita o sentido Site para Entregas |
| Contexto do Bão (L28) | Sem envelope de fatos combinados com o cliente | Observação do pedido já aparece | Depende de contrato a definir; nada foi inferido |

Pendente para homologação conjunta: revisão de um pedido real de teste do início ao fim, rastreio e Pix.

## Reconferência com a PR #188 (`ccd3d945`, 22/12 à noite)
- 14 commits desde `8877523c`. Nenhum arquivo de integração, API de pedidos ou relay mudou; as mudanças são de Admin, vitrine, Bão, urgência de agendados e horário da loja.
- `test-fin01-bilateral.cjs` do Site, contra esta branch: passa depois de o teste carregar `lib/integration/server/receiptIntegrity.ts` no receptor do Entregas (conferido em cópia descartável).
  Sem isso ele falha com `Unexpected import ./receiptIntegrity`: ajuste pendente no teste, do lado do Site, para quando este Entregas for a referência.
