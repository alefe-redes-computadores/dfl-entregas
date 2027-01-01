# E01 GOLD R2 — matriz única de cobertura

> Registro histórico de 19/12/2026. Não é autoridade: ver `AGENTS.md` (Hierarquia de autoridade).

Branch `claude/epic-fermat-is4y8s`. Atualizada em 2026-12-19. "Pendente não é PASS".
Legenda: **IMPL** implementado+validado (tsc + teste) · **EXISTENTE** já correto no código, auditado, sem alteração · **EXT** dependência externa (parte interna feita) · **PARCIAL** · **ABERTO** não tratado nesta rodada · **HOMOL** homologação física pendente (gate do dono).

| Item | Tema | Status | Evidência / observação |
|---|---|---|---|
| EN02 / EN24 / E01-D04 | Observação de cliente × endereço × pedido | **IMPL** | `lib/customer-relationship-notes.ts`, teste `scripts/tests/relationship-notes.test.ts`; causa raiz removida (`findOrCreateCustomer` e `nova/page.tsx` não copiam mais a observação do pedido para o cliente). Painel `CustomerRelationshipHistory` em Cliente e Detalhes. |
| EN14 / E01-D03 | Detalhes do pedido | **IMPL (visual verificado)** | Abas Pedido/Cliente/Mensagens + barra inferior Contato/Destino/Editar/Mais (menu: mensagens, cliente, copiar endereço); pendência Pix sinalizada na aba. |
| EN20 | Caixa físico / troco da rota | **EXISTENTE, verificado visualmente** | `lib/route-cash-flow.ts`, `RouteCashPulse`, checklist de saída. Exemplo do mockup (troco inicial 5, pedido 50, recebido 100) reproduzido no emulador: "Faltam R$ 45,00 em espécie", Pix previsto R$ 45,00, retorno previsto R$ 100,00. |
| EN17 / EN18 | Busca de clientes (normalização, mesclados filtrados, motivo do match) | **EXISTENTE (sem alteração)** | `components/deliveries/CustomerAutocomplete.tsx`: lista derivada do estado vivo a cada render (`customers.filter(!merged_into)`), por isso excluir/editar/sincronizar não deixa resultado-fantasma por construção; homônimos e telefones/endereços distintos não são fundidos (pontuação por nome/telefone/endereço/referência, motivo do match exibido). Exercitado no laboratório Chromium (busca → seleção → Alterar → outra pessoa, 5 larguras). Não há teste de unidade isolado da regra (ela vive no componente): pendência de teste, não de comportamento. |
| EN12 / EN13 / BM09 | Pix: chave copiada ≠ pago; conferência | **IMPL (visual verificado)** | Cartão âmbar com valor e botão "Conferir pagamento" nos detalhes; mesma ação por ID no alerta (linha com pedido, valor e CTA) e no cartão da parada ("Conferir Pix pendente"). Reenvio/cancelamento de lembretes: contrato do Guardian (**EXT**). |
| V10 | Troca de forma de pagamento após o pedido | **EXISTENTE** | `app/entregas/editar` (cashToPix, split, troco, bloqueio Pix do Site). Caixa/troco da rota e cartão do motoboy são derivados dos pedidos (recalculam sozinhos). Invalidar mensagens/lembretes já emitidos é do emissor: **EXT** (Guardian). |
| EN26 / E01-D01 | Central de alertas | **PARCIAL (visual verificado)** | Seção Ações separa o que pede decisão; linha Pix mostra pedido, valor e CTA. Seção "Atividade recente" (saídas/conclusões reais de rota) implementada. |
| EN11 / BM01–BM08 / BM11 | Central de mensagens por pedido | **EXT/PARCIAL** | Infra `lib/operation/message-history.ts` + `components/messaging/*` existe; emissor/políticas pertencem ao Guardian. Aba Mensagens agora acessível nos detalhes. Contratos externos: não simulados. |
| E01-D10 / EN27 | Compartilhar com motoboy | **EXISTENTE** | `RouteAccordion`: Rota/Checklist/Dinheiro × Compacta/Orientada, prévia do texto exato, checklist em texto ou imagem. Auditoria das 4 combinações em aparelho: **HOMOL**. |
| E01-D02 | Cartão compacto/detalhado | **IMPL (verificado)** | Ações do cartão agora com rótulos visíveis (Copiar/Contato/Editar); cartão já expande para detalhes. Botão "Detalhes" visível expande o cartão (itens, observação, mensagens) e "Minimizar" recolhe; alternância Compacto/Detalhado por rota (preferência do aparelho) implementada e verificada; botão "Mapa" no cartão (paradas de um pedido) implementado. |
| EN21 | Rascunho de rota persistente | **IMPL** (sessionStorage; limpo ao salvar) | `app/rotas/nova/page.tsx`. |
| EN05 | Seções vazias na Home | **EXISTENTE** | Concluídos só renderizam com `closedRoutes.length>0`; histórico acessível. |
| E01-D05 / EN10 | Preparar pedido | **IMPL (visual + gravação verificados no emulador)** | Cartão de preparo com identidade, estado real e checklist por item (`preparation_checklist`, `lib/preparation-checklist.ts`, teste `preparation-checklist.test.ts`); não altera o fluxo Iniciar preparo/Marcar pronto. Duplo toque idempotente por chave; marcas órfãs ignoradas. |
| EN28 / V02 | Formulário de nova entrega | **EXISTENTE (funcional) + HOMOL (visual)** | Rascunho persistente, proteção de saída, campos por modalidade (entrega/retirada/balcão), validação contextual e CTA protegido do teclado (`form-viewport-policy`) já existem e passam no laboratório Chromium. Capturas de 390px (emulador) conferidas. O reagrupamento estético adicional não foi feito por exigir julgamento em aparelho; sem pendência funcional. |
| EN29 / V05 | Estatísticas na visão rápida | **IMPL + fixtures** | KPIs da Visão rápida são links com a mesma fonte das listas; atalhos Hoje/7/30 dias para Relatórios (`?periodo=`); `buildReportModel` validado com fixtures (`report-periods.test.ts`); valor sem quebra de linha; vazio/sem dado distinto. Falta apenas dado real (**HOMOL**). Sem métrica inventada. |
| EN22 / EN23 / D11 | Ferramentas de rota / checagem de saída | **EXISTENTE + IMPL parcial** | `components/routes/RouteDepartureChecklist.tsx` (384 linhas): checagem única com pedidos, bebidas por unidade, destinos/instruções, troco, observação e conferência por parada física; progresso `role=progressbar` calculado só dos itens reais (sem percentual fictício); saída atômica/idempotente (EN07 validado em emulador). Ferramentas da rota: Compacto/Detalhado e compartilhamento agrupados (verificado em 390px). |
| EN01 | Duplicidade relacional de cliente | **IMPL/validado (emulador)** | Cenário `scripts/emulator-e2e/en01-one-customer-auto-number.cjs`: 2 pedidos manuais da mesma pessoa/endereço → 1 cliente, mesmo `customer_id`. Código: `findOrCreateCustomer` (fila por identidade, evidência, transação). Dados reais: **HOMOL**. |
| EN06 / EN07 / EN10 | Falhas na primeira tentativa | **EN07 e EN10 validados em emulador; EN06 EXT** | EN07: `en07-concurrent-departure.cjs` — dois aparelhos iniciando a mesma rota simultaneamente → exatamente 1 saída (`departure_operation_id` único, `departure_ready_revision`=1), o outro recebe "A rota foi atualizada…". EN10: `en10-double-tap-prepare.cjs` — triplo toque grava `preparation_started_at` uma vez, sem erro de página. EN06 (confirmação de entrega do Site) depende do Site/VPS: contrato e fila existentes não alterados; **HOMOL** com Site real. |
| EN15 | Roteirização inteligente | **EXISTENTE** | `lib/route-intelligence.ts` (`buildSmartRouteOrder` partindo da loja, urgentes/travadas fixas, `geometricCircuitMeters`, matriz viária `fetchRoadMatrix` do provedor já contratado) + prévia comparativa em `RouteAccordion`. Ordenação manual preservada; sem coordenadas, mantém a sequência. Sem serviço novo. |
| EN16 | Urgência contextual | **IMPL** | Alerta de aumento de distância já existia (confirmação obrigatória). Agora, se há parada urgente na rota, mostra nota neutra "Prioridade urgente na rota… (+X). Não é erro." com a diferença real. |
| EN25 | Componente de endereço reutilizável | **EXISTENTE** | `CustomerDestinationSheet` + `RegisteredPlaces` + `customer-places` (busca de local, pré-visualização, complemento, nota contextual); destino temporário nunca promovido ao cadastro (aviso explícito em `entregas/nova`). Validado nos emuladores `customer-places`. |
| BM10 | Pix contextual | **EXISTENTE (UI) / EXT (mensagem)** | Detalhes distingue "Na entrega", "Chave Pix copiada" (`site_pix_key_copied_at`) e "Confirmado"; copiar não confirma. Cancelamento/reenvio de lembretes pertence ao emissor (**EXT**). |
| BM12 | Isolamento de testes | **EXT** | Política de supressão de mensagens reais em pedidos de teste é do Guardian/worker; o Entregas não envia nada (nenhum teste desta entrega enviou mensagem). |
| V01–V10 | Vídeo de referência | **Classificados individualmente** | V01 histórico no pedido: IMPL (aba Mensagens). V02: ver EN28. V03 busca/destino temporário: EXISTENTE. V04 rotas/checagem: EXISTENTE. V05: ver EN29. V06 relacionamento/navegação: IMPL (histórico por cliente/endereço/pedido; retorno com contexto existente). V07 criação de rota: EXISTENTE + IMPL (rascunho). V08 identidade/acabamento: IMPL nos novos componentes. V09 mensagens reais: **EXT**. V10: ver acima. O vídeo original nunca foi enviado: são hipóteses, não bugs provados. |
| Padronização visual transversal | Loja, Mais, relatórios, vazios/erro/loading | **EXISTENTE (verificado em 390px)** | Capturas de Início, Loja, Mais, Relatórios, Clientes e Rotas no emulador: mesmo tema escuro premium, ícones Lucide, cartões compactos, cor semântica; sem rolagem horizontal. Laboratório Chromium confere 5 larguras (320–430). Telas sem imagem de referência não foram reescritas (preservar patrimônio). |

## Gates do dono (não executados)
Assinatura do APK · homologação física · merge · publicação. Nada foi enviado ao `main`.

## Verificação
`npx tsc --noEmit` limpo; `npx tsx scripts/tests/relationship-notes.test.ts` OK. `next build` compila; prerender falha apenas por ausência de chaves Firebase locais.

## Verificação visual (emulador local, 390px)
Início, detalhes (abas Pedido/Cliente/Mensagens), ficha do cliente, nova entrega, notificações e conferência de saída foram abertos e inspecionados. Defeitos achados e corrigidos: 'Av. Brasil' truncada; 'Principal · Principal'; '1 registros'; Pix a cobrar rotulado 'Cobrar cartão' (card de parada).

## Número do pedido manual (decisão do Guardian, opção A + RESIDUAL CLOSURE 01)
Módulos: `lib/manual-order-number.ts`, `lib/device-slot.ts`. Testes: `scripts/tests/manual-order-number.test.ts` (puro) e `scripts/test-device-slot-emulator.cjs` (Firestore real, no job `firestore-emulator`).

**Arquitetura (Local First, sem bloqueio de rede):** cada aparelho recebe UMA VEZ um *espaço de numeração* alocado por transação em `store/device_slots` (contador + mapa aparelho→espaço; idempotente por id do aparelho). Depois numera offline apenas dentro do próprio espaço, então espaços distintos nunca colidem — não há renumeração na sincronização. O login do Google já exige estar online na primeira abertura, portanto a alocação ocorre no `initData` sem atrasar nenhuma operação.
- Aparelho 1: `AAMMDD-NNN` (formato original). Demais: `AAMMDD-ANNN`, `-BNNN`… (`Z`→`AA`…). Antes de obter espaço (aparelho antigo abrindo offline pela 1ª vez após a atualização): espaço provisório aleatório persistente de 6 caracteres criptográficos `AAMMDD-0XXXXXX-NNN` (~1 bilhão; valores antigos de 4 continuam válidos), disjunto dos espaços alocados (letras) e do espaço 1 (dígitos).
- Preservados: números do Site/plataformas (`needsManualOrderNumber`), pedidos históricos (nunca alterados), número já gravado (idempotente por id, estável em edição/sync/reprocesso). Nunca fragmento de UUID.
- Evidência (emulador real): 6 aparelhos alocando ao mesmo tempo → espaços 1..6 sem repetição nem buraco; repetição do mesmo aparelho não consome espaço; 150 pedidos numerados offline (25/aparelho) e reconciliados no Firestore → 150 números únicos, números já emitidos inalterados; documento de espaços ilegível a não-proprietário. `findDuplicateOrderNumbers` existe como diagnóstico (não renumera).
- Risco residual honesto: só o espaço provisório (~1 em 1 bilhão por par de aparelhos nunca sincronizados) é probabilístico; some após a primeira abertura online da versão nova. Se o localStorage do aparelho for apagado, ele recebe um espaço novo (sem reuso de números).
- Mensageria: propaga `order_number` a partir de `order_id` (contrato existente), sem segundo emissor.

## Mensagens por pedido
`userMessageLabel`/`userMessageSummary` (`lib/operation/message-history.ts`, teste `message-user-states.test.ts`): Aguardando · Enviada (aceite do provedor) · Entregue (somente com recibo da fonte; o contrato v1 atual não traz) · Superada (supressão por substituição) · Falha · Sem confirmação. Nenhum estado simulado.

## Visões 7/30 dias
Cálculos de `buildReportModel` validados com fixtures controladas (`report-periods.test.ts`: 7 e 30 datas de calendário incluindo hoje, período anterior, origem, ticket médio). A Visão rápida da Home leva a `/relatorios?periodo=7d|30d`. Dados reais: **HOMOL**.

## Classificação das 27 falhas pré-existentes (RESIDUAL CLOSURE 02)
Linha de base (`d36a878`, antes desta entrega) e HEAD falham nos MESMOS 27 contratos locais; nenhuma é regressão desta entrega. Reexecutadas individualmente para classificar:

| Classe | Qtde | Contratos | Tratamento |
|---|---|---|---|
| A. Dependem de emulador/laboratório (não rodam sem Firebase Emulator/Chromium) | 16 | `bot-sync-acceptance`, `customer-identity-360`, `customer-places`, `delivery-creation`, `financial-epoch1`, `financial-epoch1-auth`, `r85-stock-freight`, `v111-r44-owner-only` (+ `device-slot`, novo) → **executados no job `firestore-emulator` da PR e verdes localmente com o emulador**; `r85-browser-lab` → job `chromium`; `v111-r24/r26/r36/r43/r64` exigem portas/projetos de emulador legados que nenhum workflow sobe | Ambiental. Os 9 ligados à PR são gate real; os 5 legados não estão em CI e não foram modificados |
| B. Sandboxes de contrato desatualizados por refator anterior do lado da mensageria (módulo `../manualPickupPolicy` não previsto no sandbox) | 3 | `dfl-msg-m2-handshake`, `dfl-msg-m7-entregas`, `r52-canary-address` | Legado incompatível; pertence ao executor da mensageria (arquivos de `lib/integration/server/*`). Não alterado |
| C. Contratos legados (texto-fonte/sandbox) que já falhavam na linha de base; causa específica não investigada a fundo — só se confirmou que não decorre desta entrega | 8 | `dfl-msg-m4/m8-entregas`, `r68-fix1-duplicate`, `route-cash-flow-v3c`, `v112-r82-r3-compat`, `v112-r82-r4-contracts`, `v112-r83-draft-lifecycle`, `v17-1/2/3` (route fastlane, recovery) | Falham idênticos na linha de base (provável contrato legado incompatível). Não enfraquecidos nem removidos; dívida de contrato a revisar pelo Guardian |
| D. Regressões reais introduzidas por esta entrega | **0** | — | Os 4 contratos que a entrega chegou a quebrar (`r220`, `r78-premium360`, `v112-r80`, + sandbox do `delivery-creation-emulator`) foram corrigidos no código/harness sem relaxar asserção |

Falhas reais que os workflows da PR apontaram e foram corrigidas (não eram preexistentes): sandbox do store sem o helper de numeração; laboratório de navegador com o detalhe do pedido em abas; barra de ações presa à aba Pedido e cobrindo o fim do conteúdo; espaço em branco em arquivo de teste.

## Certificação dos workflows da PR #33 (RESIDUAL CLOSURE 02)
Commit `a8538661`: **search-and-regression ✔, chromium ✔ (5 larguras, 320–430px), firestore-emulator ✔ (inclui `test-device-slot-emulator`), Build estático isolado ✔**. Localmente: `tsc` limpo, `scripts/pre-apk.cjs` = 391 suítes sem erro, laboratório Chromium completo exit 0.

Defeitos reais que os workflows apontaram e foram corrigidos SEM relaxar nenhuma asserção:
1. Sandbox do store (`test-delivery-creation-emulator`) não conhecia o helper de numeração → helper carregado no sandbox.
2. Laboratório de navegador: detalhe do pedido agora em abas → o teste abre a aba correta (`#order-tab-cliente`/`mensagens`), mesmas asserções.
3. **Barra de ações fixa cobria o fim do conteúdo** (e ficava só na aba Pedido) → barra visível em todas as abas + espaçador no fim da página (medido: último botão a 454px, barra a 493px em 320×568).
4. **CTA "Conferir pagamento" espremia o texto do alerta em 320px** → CTA movido para baixo da descrição.
5. **`Av. Brasil` corrigido sem quebrar o contrato legado V25.4** (continua removendo "Brasil/Brazil" país; nome de logradouro protegido).
6. **Sugestão de observação ao escolher cliente antigo** (contrato VII "Somente A"): cadastros sem nota estruturada mantêm a sugestão legada; com notas estruturadas só o escopo do endereço (EN02 preservado; pedido nunca grava de volta no cliente).
7. Artefatos do laboratório (`r85-browser-evidence/`) que entraram por engano foram removidos do versionamento.

Evidências comportamentais preservadas: EN01 (1 cliente, números sem colisão), EN07 (saída única sob concorrência), EN10 (triplo toque → um registro) — cenários em `scripts/emulator-e2e/`; a numeração distribuída tem agora teste de Firestore real no CI.

## MASTER-R01 — revisão da unicidade distribuída (fragilidades comprovadas e correções)
Revisão contra o HEAD auditado `bdea6be5`. Achados reais e correção (sem rede síncrona, sem renumerar nada existente):
1. **Sequência local derivava só do estado em memória** → exclusão do último pedido, cache restaurado/limpo ou duas chamadas concorrentes no mesmo aparelho podiam reemitir um número. Corrigido com **livro-razão local** (`createStorageLedger`, `localStorage`): contador monotônico por dia+espaço que nunca regride, atualizado de forma síncrona (exclusão mútua no mesmo tique JS) e idempotência por id (reenvio após ACK perdido recebe o MESMO número). Números de pedidos excluídos nunca são reutilizados.
2. **Espaço provisório de 4 caracteres com `Math.random`** → agora 6 caracteres de `crypto.getRandomValues` (5000 aparelhos simulados, 0 colisões no teste); valores antigos continuam válidos.
3. Testes: `manual-order-number.test.ts` cobre concorrência local, exclusão, cache restaurado, reprocessamento, lote, espaços independentes, `localStorage` ilegível/quota, provisório legado; emulador real (`test-device-slot-emulator.cjs`) usa o livro-razão em 6 aparelhos × 25 pedidos.
4. **Limites declarados:** (a) número consumido por criação que falha não volta (lacuna, nunca duplicidade); (b) duas abas do MESMO aparelho gravando o `localStorage` no mesmo instante poderiam ler o mesmo contador — janela de microssegundos, mitigada porque o número também é conferido contra os pedidos conhecidos; (c) `localStorage` apagado gera novo espaço (sem reuso).

## MASTER-R03 — as 27 falhas pré-existentes × contratos modificados
Método: para cada contrato legado não ambiental que referencia arquivos alterados (m4, m8, r68, r82-r3, r82-r4, r83, v17-1/2/3, r52), executou-se uma cópia "continua após falha" (asserções registradas em vez de interromper) na linha de base e no HEAD e comparou-se o CONJUNTO COMPLETO de asserções que falham: **idêntico nos 10 casos (0 novas, 0 a menos)**. Assim, nenhuma asserção posterior ao primeiro erro — que poderia estar escondendo regressão — falha por causa desta entrega. r52/m2/m7 quebram no sandbox (módulos `manualFirstStopPolicy`/`manualPickupPolicy` não previstos, lado mensageria); com stubs temporários, o resultado também é idêntico entre base e HEAD. Nenhuma proteção permanente (Epoch1, identidade, assinatura, Local First) tem contrato falhando; os contratos desses temas rodam em `pre-apk.cjs` (391 suítes) e no CI e passam. Nada foi enfraquecido.

## Addendum — Supply Intelligence 360 Gold (DS01–DS08, EI01–EI05)

Escopo proporcional: auditoria do código real, reutilização dos motores existentes, sem arquitetura paralela. Prints do caderno são referência de design, valores ilustrativos.

| Item | Estado | Evidência / observação |
|---|---|---|
| EI02 preço automático | IMPLEMENTADO | `StockSupplyForm.tsx` (efeito `autoPriceRef`): ao ter fornecedor + produto e preço vazio, aplica o último preço da combinação (mesma embalagem/conversão); nunca sobrescreve digitação; troca de fornecedor/produto recalcula só se o campo ainda é o automático; sem histórico mantém campo vazio. Dados síncronos do store (sem corrida assíncrona). "Usar preço" e alertas de variação preservados |
| EI03/EI04 custo efetivo e comparação | IMPLEMENTADO (lib) + EXISTENTE (UI) | `lib/stock-effective-cost.ts` + `scripts/tests/stock-effective-cost.test.ts` (100 pães 80/105/150/200; 40 pães + R$5 = R$37 / R$0,925; sem histórico ≠ zero; economia só potencial). Painel por fornecedor já existe em `StockPurchaseIntelligencePanel` |
| DS08 resumo compacto | IMPLEMENTADO | `StockSupplyForm.tsx`: seção recolhível única "Observações e custos adicionais" com resumo (valor · obs.) e abertura automática quando preenchida (nada preenchido fica oculto); resumo itemizado e métodos Não informado/Dinheiro/Pix/Cartão já existiam. Contrato: `scripts/test-supply-360-contract.cjs` |
| DS02/DS03/DS04/DS05 | EXISTENTE (verificar na homologação visual) | rotas `estoque`, `estoque/movimentar`, `abastecimentos/coletas`, painel de inteligência e resumo itemizado de compra já presentes; ajustes finos visuais dependem de homologação física |
| DS01 modo supermercado | EXISTENTE (verificado no código) | `ShoppingSession.tsx`: progresso real (itens conferidos/pendentes), busca, filtro "só pendentes", edição de preço por item, rascunho local por conta com retomada, planilha "Revisar fechamento da compra" antes de efetivar, trava contra fechamento duplo, aviso de divergência com cupom. Agrupamento por categoria existe (`itemCategory`). Leitura de código de barras IMPLEMENTADA reaproveitando `StockBarcodeFinder` (variante `compact`, BarcodeDetector quando suportado + digitação manual; câmera só por ação explícita; código fora da lista não marca nada). Resto a validar na homologação visual |
| DS06/DS07 vínculo frete↔coleta | EXISTENTE | proteção `freightPosted` preservada; não alterada |
| EI01 baixa automática de bebidas | IMPLEMENTADO (validado em unidade) · HOMOL física | `lib/stock-beverage-auto.ts` (plano puro), `components/stock/BeverageAutoDeduction.tsx` (executor, montado no layout), `resolveDeliveryBeverages` em `lib/stock-beverage-reconciliation.ts` (reaproveita o parser único e o catálogo). Evento canônico = pedido `completed` (`completed_at`). Id de operação determinístico `bev-auto:{pedido}:{produto}:{seq}` gravado por `addStockMovement` (transação; id existente = no-op), origem/pedido em `source_kind`/`source_delivery_ids`. Edição → só a diferença; cancelamento/reabertura/descarte → reversão única; replay, reimportação, toque duplo e dois aparelhos não duplicam; produto desconhecido/ambíguo/volume diferente (1L≠2L) não baixa nem cria SKU; saldo insuficiente → alerta explícito sem bloquear. Só pedidos efetivados após `BEVERAGE_AUTO_ACTIVATION` (2026-12-20 UTC); a revisão manual não repete esses pedidos (continua listando não resolvidos). Teste: `scripts/tests/stock-beverage-auto.test.ts` (aceitação com o planejador canônico `planStockMovement`: 24→23, replay 23, edição 22, cancelamento 24, reversão única, auditoria origem/pedido, saldo insuficiente recusado; aliases, ambíguo, 2 aparelhos). Executor reavalia mudanças que chegam durante uma execução e volta a tentar baixa recusada por saldo quando o saldo do produto muda. Limitações: pedido excluído não reverte (sem mutação silenciosa de histórico); quantidade fracionária só existe para unidade 'un' (inteira); cenário offline/dois aparelhos real depende de homologação física |
| EI05 T09 performance | MEDIDO (planejamento EI01) | Cenário equivalente antes/depois, mediana de 7 execuções em Node local: 2000 pedidos, 300 produtos, 2400 movimentos → **267,8 ms → 11,5 ms** (catálogo indexado uma vez por planejamento + índice pedido→produtos, eliminando varredura quadrática). Demais telas: não medidas em aparelho; nenhuma métrica inventada |


## Auditoria global de correção (diff completo da PR #33 contra `main`)

Revisão de correção em todo o diff. 7 defeitos reais encontrados e corrigidos, cada um com teste (`scripts/test-pr33-audit-contract.cjs` e testes de unidade):

| # | Defeito | Correção |
|---|---|---|
| A1 | Mudança de catálogo (produto desativado, unidade trocada, nome ambíguo) gerava reversão de bebidas em massa para pedidos ainda efetivados | `lib/stock-beverage-auto.ts`: com o pedido efetivado, só reverte quando a resolução atual é completa e o produto segue ativo/'un'; cancelamento real continua revertendo (teste `catalog-change`) |
| A2 | Editar um pedido Loja apagava o número comercial local e rotacionava a revisão de contato (risco de reenvio de aviso) | `app/entregas/editar/page.tsx` preserva `order_id` de pedido Loja que já era Loja |
| A3 | Com 200 notas, a nova nota era descartada em silêncio | `addCustomerRelationshipNote` detecta duplicidade por id, não por tamanho |
| A4 | Abrir compra salva para editar trocava preços zero (bonificação) pelo último preço | preço automático só em linhas novas |
| A5 | Painel de notas mantinha o endereço do pedido anterior ao navegar entre pedidos | `key` por pedido/cliente+endereço |
| A6 | Nota de endereço com ID posicional/legado acompanhava outro endereço após edição | `address_snapshot` gravado na nota; nota só vale se o texto atual do destino coincide (mesmo padrão dos vínculos de local); notas antigas mantêm o comportamento anterior |
| A7 | Modo privacidade exibia o valor do Pix no alerta da Início | valor mascarado `R$ •••` |
| A8 | Número manual era reservado no ledger antes das validações: tentativa recusada abria buraco na sequência | numeração movida para depois das validações síncronas; reenvio do mesmo pedido reutiliza o número |
| A9 | Pedido de plataforma convertido para Loja ficava sem número comercial | `updateDelivery` gera número próprio só nessa conversão; Loja existente nunca é renumerado |
| A10 | Falha ao gravar uma nota podia deixar na tela outra nota não gravada (corrida entre duas notas) | desfazer remove só a nota que falhou |
| A11 | Corte local em 200 notas divergia do servidor (arrayUnion não corta) e o documento podia crescer sem limite | cópia local igual ao servidor; limite explícito de 1000 registros gravados com mensagem |
| A12 | Formulário de edição copiava a observação permanente do cliente para o pedido (violação EN02) | usa `addressNoteDefault` do destino escolhido, igual a Novo pedido |
| A13 | Preço automático ficava na linha após trocar produto/fornecedor sem histórico | sem sugestão válida, o preço que o automático pôs é retirado |
| A14 | Zero digitado de propósito (bonificação) era sobrescrito pelo último preço | só campo vazio ou o valor do próprio automático é preenchido |
| A15 | Campo Observação recolhia (perdendo foco/teclado) ao apagar o texto | seção aberta por conteúdo permanece aberta |
| A16 | Linha do tempo do pedido ficava invisível para perfis sem a aba Mensagens | linha do tempo vai para a aba Pedido quando Mensagens não existe |
| A17 | Barra fixa de ações cobria o campo digitado com o teclado aberto (Android) | `data-dfl-hide-on-keyboard` + regra global |
| A18 | Marcações do checklist de preparo de dois aparelhos se sobrescreviam (lista inteira regravada) | ação `togglePreparationItem` com arrayUnion/arrayRemove do item tocado |
| A19 | Trocar o destino mantinha a nota do destino anterior na observação (EN02) | nota automática do destino anterior é substituída; texto digitado é preservado (Novo pedido e Editar) |
| A20 | "Descartar e sair" da Nova rota deixava o rascunho, que voltava ao reabrir; rascunho valia para outra conta/dia | descartar apaga; rascunho por conta e dia operacional |
| A21 | Rascunho restaurado tratava nome sugerido como digitado (pulava a checagem de sequência → "Rota 3" duplicada) e restaurava motoboy removido | rascunho guarda se o nome foi sugerido e recalcula a sugestão; motoboy inativo/removido é ignorado |
| A22 | "Detalhado" aparecia marcado após reabrir com cartões recolhidos; pedidos novos e outras rotas não seguiam | modo aplicado a pedidos novos e após reabrir; todas as rotas acompanham; toque individual respeitado |
| A23 | Espaço de numeração: contador ausente voltava a 1 e o cache local era aceito sem conferir o servidor (doc reiniciado/outro projeto) → dois aparelhos no mesmo espaço | contador nunca abaixo do maior espaço; cache conferido online; espaço ocupado é trocado; teste no emulador Firestore |
| A24 | Armazenamento sem gravação gerava id novo a cada chamada → espaço novo a cada abertura (documento crescendo) | id/provisório fixos na sessão; sem id persistido não aloca |
| A25 | Relatórios somavam pedidos cancelados do Site em valor, cobrado, entregas, ticket e motoboy | cancelados só no recorte de situação; métricas de venda e logística iguais ao acerto |
| A26 | Acerto esperava do motoboy o valor econômico (com subsídio de plataforma) em pedido em dinheiro | dinheiro físico = valor cobrado do cliente; legado sem cobrança preserva o valor antigo |
| A27 | Divisão de pagamento que deixasse de fechar com o valor sumia do caixa da rota e do acerto | gravação recusada quando a divisão não fecha com o valor cobrado |
| A28 | Aviso "Sem timestamp" mostrava 0 em Hoje/7/30 dias; "Hoje" não virava à meia-noite com a tela aberta | contagem da população limpa inteira; janela recalculada na virada do dia |
| A29 | "1.000" digitado/restaurado virava R$ 1 no troco da rota | ponto em grupos de 3 dígitos é milhar (pt-BR) |
| A30 | Nota de endereço caía no endereço principal quando o destino do pedido não estava no cadastro (ou ID antigo mostrava "sem endereço") | escolha explícita do destino; seletor aparece mesmo com um endereço |
| A31 | Texto digitado durante gravação lenta da nota era apagado | só limpa se o texto ainda é o enviado |
| A32 | Unificar duplicados deixava as notas de relacionamento no cadastro incorporado | notas movidas sem duplicar; nota de endereço aponta para o destino consolidado; desfazer restaura; teste no emulador |
| A33 | "Principal · Principal" e legado "Principal" que deixou de ser principal | rótulo único compartilhado (ficha e Locais) |
| A34 | Normalização de endereço apagava o "n" inicial ("Rua Nova" = "Rua Ova"), removia "Brasil/Minas Gerais" do nome da rua e usava o número do nome da rua como número da casa | marcador de número só antes de dígito; cidade só fora do logradouro; número indicado/após vírgula |
| A35 | Edição de cliente: campo apagado (observação, código, avatar) voltava; salvar sem mexer em endereços regravava a visão consolidada (IDs de locais/notas) | campo apagado grava vazio; contatos não tocados não são regravados |
| A36 | Contador "Revisões" incluía grupos marcados "Não são duplicados" | mesma lista da tela de revisão (local + servidor) |
| A37 | Ajuste do acerto travava após recusa definitiva do servidor (só saía trocando de página) | recusa definitiva libera a tentativa; falha ambígua mantém o mesmo id (sem duplicar) |
| A38 | Editar rota de motoboy desativado falhava ("Informe o nome e o motoboy") | motoboy atual continua selecionável e válido na edição |
| A39 | Rota aberta pela ficha do motoboy ou pela lista perdia o retorno (filtros, motoboy, busca) | retorno contextual e ids codificados |
| A40 | Ordenação de rotas do dia mutava o array memoizado | ordenação sobre cópia |
| A41 | Diálogos de calendário e cadastro rápido sem Escape/voltar/foco | useOperationalDialog nos dois modais |
| A42 | Datas de acerto sem fuso fixo | timeZone America/Sao_Paulo em ficha e texto de acerto |
| A43 | Cadastro rápido de motoboy sem regra de pagamento silencioso | aviso explícito após salvar (rotas/nova e rotas/editar) |
| A44 | Paradas de rota finalizada piscavam antes de recolher | estado inicial derivado da situação da rota |
| A45 | Filtro de acertos lido de window.location em efeito | useSearchParams dentro de Suspense |

Residual documentado (não corrigido, exige mudança de autoridade): registrar nota avança `updated_at` do cliente e pode fazer um formulário de edição aberto em outro aparelho pedir revisão ("alterado em outro aparelho") — comportamento conservador, sem perda de dados. O mesmo vale para marcações do checklist de preparo durante uma edição aberta em outro aparelho.

## Reconciliação R2 (inventário 02-INVENTARIO R2 × código atual)

Escopo MASTER-R02 confrontado com os critérios de aceitação do inventário R2. Status sem evidência não sobe para PASS. "EXT" = depende do Site/VPS/Guardian de mensageria; "ABERTO" = critério sem evidência nesta rodada.

| Item R2 | Critério-chave do inventário | Estado atual | Evidência / pendência |
|---|---|---|---|
| EN06 | Primeira ação válida conclui ou informa erro real, sem duplicar | EXT | Autoridade e ACK do Site; sem reprodução de primeira tentativa do Site nesta rodada |
| EN15 | Partir da loja, reduzir retornos, sem inventar distância | EXISTENTE | `lib/route-intelligence.ts`; ordenação manual preservada |
| EN16 | Mostrar diferença e motivo da prioridade urgente | IMPL | Nota neutra com diferença real; validação com e sem prioridade em fixtures: ABERTO |
| EN17 / EN18 | Busca por nome, telefone, rua, número, bairro; sem fantasmas | EXISTENTE | Lista derivada do estado vivo; teste de exclusão/edição: emulador de identidade |
| EN22 | Ferramentas após a lista, detalhes sob demanda, sem progresso artificial | EXISTENTE + IMPL parcial | Progresso por métrica real de parada; agrupamento visual de ferramentas: ABERTO (validação visual) |
| EN23 | Conferência única, confirmação única, recuperação segura | EXISTENTE + IMPL parcial | `RouteDepartureChecklist`; confirmação única coberta por EN07 em emulador |
| EN25 | Componente completo de endereço para temporário e permanente | EXISTENTE | Validado em emulador de locais |
| EN26 / E01-D01 | Pendências separadas de atividade; leitura não resolve | PARCIAL | Ações e atividade separadas; contadores e navegação por ID em visual: ABERTO |
| EN28 / V02 | Formulário agrupado por tarefa, rascunho, teclado não encobre CTA | EXISTENTE (funcional) + HOMOL (visual) | Capturas 390px em laboratório Chromium; fidelidade a DS: ABERTO |
| EN29 / V05 | KPIs com mesma fonte, período explícito, vazio distinto | IMPL + fixtures | Fixtures `report-periods.test.ts`; visual dos KPIs: ABERTO |
| BM01 / BM03 | Confirmação inicial obrigatória; supressão do superado | EXT | Regras de texto e ordenação no executor do Guardian |
| BM05 / BM07 | Estados e recuperação de mensagens | EXT | Recibos e reconciliação de entrega incerta dependem do worker |
| BM06 / BM10 | Sem duplicação por cópia de Pix; cópia não confirma | IMPL (UI) + EXT (emissor) | Estado "Chave copiada" distinto de "Confirmado" |
| BM12 | Pedidos de teste sem disparo a clientes | EXT | Nenhum envio feito por esta entrega |
| V01 | Histórico de comunicação integrado ao pedido | IMPL | Aba Mensagens; diagnóstico avançado sob demanda: ABERTO (visual) |
| V03 | Busca e destino temporário com progressive disclosure | EXISTENTE | Validado em emulador; visual: ABERTO |
| V04 | Conferência sem repetir no card | EXISTENTE | Visual: ABERTO |
| V06 | Retorno à origem com filtro e scroll | IMPL | `withCurrentOperationalReturnTo` (rotas, motoboys) |
| V07 | Criação de rota compacta, rascunho, nome único | EXISTENTE + A20 | Rascunho versionado por dia e usuário; validação visual: ABERTO |
| V08 | Acabamento transversal | EM ANDAMENTO | Dark premium e densidade aplicados por padrão; auditoria visual de todas as superfícies: ABERTO |
| V09 | Mensagens reais, ordenação e autoridade de pagamento | EXT | Sem teste de mensagem real (proibido sem autorização) |
| V10 | Alteração de pagamento sincroniza caixa e rota | EXISTENTE | Derivação do caixa; invalidação de instruções emitidas: EXT |
| E01-D02 / D03 / D04 / D05 / D10 | Cards, detalhes, relacionamento, preparo, compartilhamento | Ver linhas acima | Validação visual de D02/D03/D04/D10 contra os prints: ABERTO |

### Residuais fechados nesta rodada (A41–A45, commit `f580c075`)
- A41 diálogos de calendário e cadastro rápido: Escape, voltar e foco preso.
- A42 datas de acerto no fuso de São Paulo.
- A43 aviso explícito quando o cadastro rápido de motoboy não tem regra de pagamento.
- A44 paradas de rota finalizada recolhidas antes da pintura.
- A45 filtro de acertos lido de `useSearchParams` dentro de Suspense.

### Abertos antes de certificação
1. Validação visual de DS01–DS08 e EI01–EI05 em navegador contra os conceitos do PDF Absolute Supply 360 Gold.
2. Validação visual dos critérios ABERTO acima com dados controlados.
3. Reprodução da primeira tentativa do Site (EN06) — dependência externa.
4. Mensagens reais (BM/V09) — somente em ambiente autorizado.
5. Homologação física do proprietário e pedido de opinião independente do Guardian MASTER sobre o SHA final.

### Validação visual DS01–DS08 (rodada 1, emulador, 390px)
| Conceito | Tela real | Resultado | Ação |
|---|---|---|---|
| DS02 estoque operacional | /estoque | Atalho Movimentar estava dentro de "Mais" | CORRIGIDO: Movimentar é atalho direto (grid de 4) |
| DS05 inteligência de compras | /estoque/precos (rodada 2, com 2 compras recebidas) | Cartão expandido mostra Último, Mediana, Menor, melhor histórico e aviso "não é economia garantida". Valores quebravam no meio da palavra: CORRIGIDO | ABERTO: comparação por fornecedor com barras e economia potencial em R$ (conceito R$ 70,00) não implementada |
| DS08 resumo compacto | /estoque/compras | CTA fixo desabilitado deixava texto aparecer por trás | CORRIGIDO: faixa sólida com safe-area |
| DS03 movimentação | /estoque/movimentar?id=sp1 | Prévia era só texto ("Saldo após confirmar") | CORRIGIDO: linha Antes → Movimento → Depois. ABERTO: DS03 pede controle −/+ de quantidade, ainda não implementado |
| DS04 coletas | /abastecimentos/coletas | Base sem coletas: estado vazio correto | ABERTO: precisa de coleta semeada (aguardando/em coleta/recebida) |
| DS01 modo supermercado (rodada 2) | /abastecimentos/detalhes?id=s1 | Estrutura confere (progresso, busca com código, itens com check/preço, Revisar fechamento). Divergências: texto explicativo longo no topo; total R$ 65,00 repetido três vezes (pendentes, total registrado, produtos); sem chip "Rascunho local" | ABERTO: decidir compactação do texto e do total com o proprietário |
| DS01 modo supermercado, DS06 frete e coleta, DS07 relação bidirecional | — | Não capturadas | ABERTO |
| EI01–EI05 | — | Nenhuma validação de baixa automática com saldo 24→23 nesta rodada | ABERTO: roteiro físico |

## Bloco A — integridade operacional (evidência do HEAD da rodada)

| Item | Situação | Evidência |
|---|---|---|
| EI01 bebidas — sequência de saldo | PASS-LAB (ponta a ponta no app) | Pedido semeado no emulador, app real executando o `BeverageAutoDeduction`. Saldo Coca-Cola 1L: 24 → 23 (efetivado) → 23 (reabertura/replay) → 22 (edição para 2) → 24 (cancelamento). Livro: saída 1, saída 1, entrada 2 (saldo líquido zero, origem e pedido em cada movimento). |
| EI01 — sem checkbox manual | PASS-CÓDIGO | O executor é automático, montado no layout; não há checkbox de ativação no formulário. |
| EI01 — planejador (duplo toque, replay, edição, troca de produto, ambíguo, desativado) | PASS-LAB | `scripts/tests/stock-beverage-auto.test.ts` (acceptance 24→23→23→22→24 com `planStockMovement`). |
| EN10 — preparo/tentativa com duplo/triplo toque | PASS-CÓDIGO + contrato | `attemptBusyRef` síncrono antes de qualquer `await`; confere versão do pedido e rota; contrato em `test-pr33-audit-contract.cjs`. |
| EN20 — caixa (troco, Pix, reaproveitamento) | PASS-LAB | `scripts/test-route-cash-flow-v3c.cjs` executa o motor real: 64/100/troco 36 → retorno 100; inicial 5 + venda 50 recebido 100 → Pix 45; duas vendas → retorno 145. |
| EN21 — rascunho antes da escrita remota | PASS-LAB | `scripts/test-v112-r83-draft-lifecycle.cjs`; falha ao salvar rascunho bloqueia o envio. |
| EN07 / numeração offline entre aparelhos | PASS-LAB (emulador, regras reais) | `scripts/test-device-slot-emulator.cjs` carrega `security/firestore.v111-r23-owner-only.rules`: 6 aparelhos concorrentes, 150 pedidos offline reconciliados, acesso negado a estranho. |
| EN06 — confirmação real com o Site | X (dependência externa) | Contrato local validado; prova real depende do Site/VPS. Sem declaração de PASS. |

Observação: o teste de numeração não verificava o acesso restrito porque rodava com regras abertas; corrigido para carregar as regras do arquivo citado.

## Frente B — suprimentos e inteligência de fornecedor (evidência do HEAD da rodada)

| Item | Situação | Evidência |
|---|---|---|
| DS01 — modo de compra compacto | PASS-VISUAL | Chip "Rascunho local salvo neste aparelho" e total único quando estimativa e confirmado coincidem; explicação em `details`. |
| DS03 — movimentação com stepper | PASS-VISUAL | Botões −/+ (±1, mínimo 0, vírgula decimal) e linha Antes → Movimento → Depois. Três "−" a partir de 2 fecham em 0. |
| DS04 — coletas por estado e filtros | PASS-VISUAL | Rota 0 semeada: 3 coletas; em andamento 1; recebidas 2. O modelo não tem estado "em coleta" separado. |
| DS05 — comparação por fornecedor | PASS-VISUAL + contrato | Página de preços: barras, preço unitário e marcador "· menor" (Pão francês: São Jorge R$ 0,80; Fornecedor B R$ 1,05). |
| EI02 — último preço do par fornecedor+produto | PASS-VISUAL + contrato | Compra nova com fornecedor São Jorge: "Último preço neste fornecedor R$ 0,80". Edição não sugere a própria compra (`excludeSupplyId`, comportamento correto). |
| EI03 — impacto da compra acima do histórico | PASS-VISUAL + contrato | R$ 1,50 contra R$ 0,80 em 100 un: "Acima do último preço: +R$ 0,70/un · R$ 70,00 nesta compra (100). Referência histórica, não cotação garantida." |
| EI04 — potencial de economia por fornecedor | PASS-VISUAL | Fornecedor B: "+R$ 0,25/unidade · potencial R$ 25,00 em 100 un (não garantido)". |
| DS06 — frete/custo total e rateio | PASS-CÓDIGO + contrato (rateio explícito); PASS-LAB nos testes de frete | Novo: `allocateByValueCents` (centavos, soma exata) e seção "Custo efetivo por item" no detalhe da compra, que rateia frete e outros custos pelo valor de linha e não altera totais. Teste: `scripts/tests/stock-freight-allocation.test.ts`. Contrato em `test-pr33-audit-contract.cjs`. Antes: testes de frete Testes de frete passam: `test-r300-p2-address-pickup`, `test-r301-pickup-policy`, `test-r301-pickup-server`, `test-r310-pickup-ux-items`, `test-r85-stock-freight`, `verify-v89-4-pickup-site-authority`. `test-r85-stock-freight-emulator` passa após carregar as regras reais (falha anterior era do harness, não do produto). Regra explícita de rateio por origem NÃO foi reimplementada nesta rodada: pendente. |
| DS07 — navegação entre compra e coleta | PASS-VISUAL | Registro único de compra+coleta: detalhe mostra "Editar compra / itens" e "Histórico da coleta"; link a partir de despesa e de acerto. |

Observação de dados: a linha de impacto do EI03 aparece só quando há referência histórica de outra compra recebida com o mesmo fornecedor (nome ou `supplier_id`).

## Bloco C — experiência aprovada (V01–V08) e divergências

Limite desta análise: as imagens dos mockups aprovados não estão no repositório nem nesta sessão; a comparação foi feita contra as especificações textuais gravadas (batches 1–3). Nenhum PASS visual foi declarado sem captura comparada.

| Item (mockup) | Situação | Evidência / lacuna |
|---|---|---|
| O4 — caixa do motoboy (EN20): troco inicial, valor do pedido, dinheiro recebido, falta de troco e projeção de saldo | PASS-CÓDIGO + contrato | Novo `lib/route-change-calculator.ts` (centavos) com `scripts/tests/route-change-calculator.test.ts` (mock: troco 50, falta 45, saldo 55). Componente `CashChangeCalculator` no caixa da rota, simulação local que não altera o troco inicial. Captura visual pendente. |
| Seleção de bebida na criação e edição do pedido | PASS-CÓDIGO | `OrderBeverageField` em `app/entregas/nova` e `app/entregas/editar`. Sem defeito comprovado; nada alterado. |
| O1 — central de notificações: abas "Ações / Atividade / Preferências" | DIVERGÊNCIA | A aba atual se chama "Avisos", não "Atividade". Não renomeada, porque "Avisos" são comunicados reais e a troca mudaria o significado. Decisão para o dono. |
| O2 — mensagens ao cliente: contadores e rodapé "Nenhuma intervenção necessária" | PENDENTE | Não implementado nesta rodada. |
| O6 — compartilhar com motoboy: tipo Rota/Checklist, nível Compacta/Detalhada, prévia, "Copiar exemplo" | PENDENTE | Não existe com esse desenho; só cópia de mensagem por pedido (`DeliveryCard`). Exige novo componente. |
| D03 — nova entrega: "Rascunho salvo", "Opções adicionais" | PARCIAL | "Rascunho salvo" existe; "Opções adicionais" recolhível não localizado. |
| D05 — preparar pedido: progresso 0/3, observação em âmbar, "Preparação em andamento" | PENDENTE | Textos não localizados nas telas atuais. |
| D11 — conferir saída: "Dinheiro disponível" e conferência operacional | PARCIAL | Checklist de saída e caixa existem; rótulo "Dinheiro disponível" não aparece. |
| D04 — relacionamento: observação por endereço, "Registrar informação" | PARCIAL | Ações existem; "Entregar na portaria" depende de dado, não de texto fixo. |
| EN17 / EN19 — busca de cliente ("Selecionar cliente", "Correspondência por endereço") e de local ("Buscar local") | PENDENTE | `CustomerAutocomplete` existe com outro desenho. |
| BM10 — textos de Pix contextual (Na entrega / Pix copiado / Confirmado) | GUARDIAN | Textos de mensagem são de propriedade do Guardian. Não autorado no Entregas. |
| Cartão de rota, KPIs e painel "Operação" (batch 3) | PENDENTE | Não comparado nesta rodada. |
| Comparação visual V01–V08 com capturas | PENDENTE | Bloqueada pela falta das imagens nesta sessão. |

## Bloco D — evidência consolidada

- Typecheck (`tsc --noEmit`), `git diff --check`, contrato PR33, `scripts/tests/stock-freight-allocation.test.ts`, `pre-apk` (391 suítes sem erro) e laboratório no SHA final: ver o registro do commit.
- Dependências externas sem PASS: EN06 (confirmação real com o Site) e BM09/V09 (recibos de mensageria do Guardian).
- Matriz completa EN01–EN29, BM01–BM12, V01–V10, DS01–DS08, EI01–EI05, T01–T10 e A01–A45: não consolidada integralmente nesta rodada; cada linha acima reflete só o que foi verificado.

## Rodada DS05 + DS08 (referência: caderno Supply 360 Gold, capturas do proprietário)

| Item | Situação | Evidência |
|---|---|---|
| DS08 — resumo compacto da compra | PASS-VISUAL (390px) | Captura `ds08_resumo_preenchido.png`: título "Resumo da compra", total, produtos e "Custo efetivo: R$ 1,50 por un" (150 / 100 un). Ressalva de disponibilidade e frete presente. Rótulo do CTA mantido como "Registrar compra" (a especificação pede CTA de registro; o print diz "Salvar compra", só ilustrativo). |
| DS05 — cartão "Economia potencial nesta compra" e ressalva de disponibilidade/frete | PASS-VISUAL + contrato (rodada DS05 de lote, ver abaixo) | Ressalva na linha EI03 e cartão por item com comparação entre fornecedores (ver seção abaixo). |
| DS06 — seletor de frete, valor e ausência de vínculo | PASS-VISUAL (existente) | Segmentado "Outro / sem vínculo · Motoboy · Uber", campo de valor e aviso "Frete sem vínculo externo permanece no custo da compra". Rótulo "Valor da coleta" do print não aplicado quando o modo é motoboy. |
| DS01, DS02, DS03 (atalhos 1/2/6/12/24), DS04 (Em coleta, histórico), DS07 | PENDENTE | Não tratados nesta rodada; listados no bloco de gaps anterior. |

## Rodada DS05 em lote (compra por fornecedor, emulador, 390px)

Lote único com a comparação por fornecedor. Helper puro `productPurchaseComparison` em `lib/stock-supplier-insights.ts` (mesma chave de produto/apresentação de `supplierPriceKey`, mesma regra de preço unitário, apenas recebido/conferido, último preço por fornecedor, compra em edição excluída). Potencial = max(0, preço atual − menor preço histórico) × quantidade; nunca negativo.

| Item | Estado | Evidência |
|---|---|---|
| DS05 — cartão "Economia potencial nesta compra" por item, com lista por fornecedor, barras, "Compra atual" e ressalva "Disponibilidade e frete precisam ser considerados." | PASS-VISUAL + unitário + contrato | Captura `ds05_economia.png` com Pão francês R$ 1,50 (100 un): economia potencial R$ 70,00; São Jorge R$ 0,80/un · R$ 80,00 "· menor"; Fornecedor B R$ 1,05/un · R$ 105,00; Compra atual R$ 1,50/un · R$ 150,00. Unitário `scripts/tests/supplier-comparison.test.ts` (caso do print, potencial sem negativo, sem histórico → null). Contrato DS05 em `test-pr33-audit-contract.cjs`. |
| Cartão aparece só com preço unitário informado e ao menos um fornecedor histórico | DECLARADO | Sem preço digitado o cartão fica oculto: não há base para comparação. |

## Rodada de fechamento do pendente (lote único)

| Item | Estado | Evidência |
|---|---|---|
| DS01 — "Total previsto" ao lado de "Conferido" no topo da sessão de mercado | PASS-VISUAL + contrato | `lote_ds01.png` em 390px: três indicadores (Itens comprados 0/2, Conferido R$ 0,00, Total previsto R$ 65,00). Rodapé "Lista completa · estimativa" mantido e pinado por `verify-v108`, sem enfraquecimento. Contrato DS01 em `test-pr33-audit-contract.cjs`. |
| DS04 — estados reais da coleta | PASS-VISUAL | `lote_ds04.png` em 390px: "Aguardando" na coleta em compra, "Recebida" no histórico. |
| O4 — calculadora de troco | PASS-VISUAL | `lote_o4_checklist.png` em 390px, dentro de "Conferir saída" da rota 1: troco inicial R$ 50,00, troco a devolver R$ 0,00, bloco "Saldo após pagamento integral e troco efetivamente devolvido" R$ 50,00 com a nota de simulação local. |
| DS02 — "Reposição prioritária" com "Ver todos" | PASS-VISUAL | Seed `seed_ds02.py` (fora do repositório, em scratchpad) define o produto Refrigerante 2L zerado com mínimo 12 e meta 24. `ds02_reposicao.png` em 390px mostra a seção "Reposição prioritária" com "Ver todos" alinhado à direita e o card "Comprar 24 unidades". Contrato DS02 mantido. |
| DS07 — relação bidirecional | PASS-VISUAL | Compra com coleta (`s4`, Fornecedor Fictício, Rota 0): detalhe mostra "Destino da coleta", "Histórico da coleta" e "Editar compra / itens" (`ds07_compra_coleta.png`, 390px). Compra sem coleta (`s2`) não mostra o histórico, como esperado. |

Divergências que permanecem: O1 ("Avisos" × "Atividade") aguarda decisão do proprietário; Bloco C segue sem comparação com as imagens dos mockups; EN06 e BM09/V09 são externos.

## Rodada DS04 + DS07 (coletas e relação bidirecional)

| Item | Situação | Evidência |
|---|---|---|
| DS04 — estado da coleta | PASS-VISUAL (parcial) | Card mostra "Aguardando" (compra em `em_compra`) e "Recebida". Captura `ds04_coletas.png` (390px). O estado "Em andamento" (`solicitado`) vem do mesmo mapeamento, verificado por código e contrato, mas NÃO apareceu na captura porque a semente não tem coleta nesse status. |
| DS04 — seção de histórico | DIVERGÊNCIA | Título continua "Coletas recebidas" (região usada pelo teste de laboratório `test-r85-browser-lab`). Print diz "Histórico de coletas"; não renomeado para não quebrar o contrato. |
| DS04 — ações Contato / Destino / Enviar do print | PARCIAL | Card tem "Ações da coleta" (compartilhar/editar) e "Ver detalhes". Ícones de contato e destino do print não replicados. |
| DS07 — relação bidirecional | PASS-CÓDIGO (rodadas anteriores) | Compra→coleta e coleta→compra por registro único (detalhe mostra "Editar compra / itens" e "Histórico da coleta"). Não reverificado visualmente nesta rodada. |

## Rodada DS03 + DS02 (movimentação e estoque)

| Item | Situação | Evidência |
|---|---|---|
| DS03 — atalhos de quantidade | PASS-VISUAL | Movimentar Coca-Cola 1L em 390px: atalhos 1 / 2 / 6 / 12 / 24 / Tudo (conforme o print). O 24 aparece desabilitado com saldo 23, por regra de saída acima do saldo. Captura `ds03_movimentar.png`. |
| DS02 — "Ver todos" na reposição prioritária | PASS-CÓDIGO + contrato | Ação reutiliza `applyStockFilter("todos", true)` do tile "A comprar". Não verificado visualmente: a seção só aparece com sugestões de compra, e o estado semeado não tem nenhuma. |
| DS02 — tiles, atalhos e planejamento recolhível | PASS-CÓDIGO (pré-existente) | Tiles Críticos / A comprar / Em compra, atalhos Contagem / Comprar / Movimentar e bloco "Planejamento e conferência" já existiam. Sem captura nesta rodada. |

## Rodada DS01 (modo supermercado)

| Item | Situação | Evidência |
|---|---|---|
| DS01 — rascunho local visível, sem total repetido, edição de preço e quantidade | PASS-VISUAL (390px) | Captura `ds01_mercado.png`: chip "Rascunho local salvo neste aparelho", indicador "Conferido" no topo (era "Total marcado"), total estimado só no rodapé, sem repetição. |
| DS01 — "Total previsto" no topo, como no print | DIVERGÊNCIA | O total previsto fica no rodapé e só aparece quando difere do conferido. Mover depende de ajustar `verify-v108` (pina "Lista completa · estimativa"). Não alterado nesta rodada. |

## Fechamento consolidado do pendente (estado no HEAD desta rodada)

Este fechamento reúne o que foi verificado e o que depende de algo que não está nesta sessão. Não há número de aprovação geral: o que está em PASS-VISUAL ou PASS-CÓDIGO não substitui a certificação do Guardian MASTER.

| Frente | Situação |
|---|---|
| DS01 modo supermercado | PASS-VISUAL (Total previsto ao lado de Conferido, rodapé estimativa mantido) |
| DS02 reposição prioritária | PASS-VISUAL (seed de sugestão, Ver todos) |
| DS03 atalhos de quantidade | PASS-VISUAL |
| DS04 estados da coleta | PASS-VISUAL (Aguardando e Recebida); "Em andamento" por código e contrato; ícones de contato e destino do print não replicados |
| DS05 economia potencial | PASS-VISUAL + unitário + contrato |
| DS06 frete por item | PASS-CÓDIGO + unitário (rateio) |
| DS07 relação bidirecional | PASS-VISUAL |
| DS08 resumo da compra | PASS-VISUAL |
| O4 calculadora de troco | PASS-VISUAL + unitário |
| Divergências abertas | O1 "Avisos" × "Atividade" (decisão do proprietário); "Histórico de coletas" × "Coletas recebidas" (pinado pelo laboratório); CTA "Registrar compra" × "Salvar compra" |
| Bloco C (V01–V08) | Não comparado com as imagens dos mockups, que não estão nesta sessão |
| EN06, BM09, V09 | Externos: dependem de confirmação do Site e de recibos de mensagem; sem PASS aqui |
| Laboratório e CI | Verde no `461985ec` (search-and-regression, firestore-emulator, chromium, build estático). Esta rodada de documentação segue o mesmo código |
| Vercel | Limite de publicação da plataforma nos commits recentes; não contornado |
| Certificação Guardian MASTER, Chromium de evidência final, matriz consolidada A01–A45/EN/BM/V/T, APK | Pendentes. APK só após aprovação física do proprietário |

## Determinação Guardian ONE — fechamento residual (rodada atual)

| Item | Situação | Evidência |
|---|---|---|
| O1 — separação Avisos × Atividade | PASS-CÓDIGO + contrato | Aba "Avisos" = ações que pedem atenção ou decisão (antiga "Ações"); aba "Atividade" = histórico cronológico (antiga "Avisos"). Identidade visual preservada, sem duplicação. Contrato O1 em `test-pr33-audit-contract.cjs`. Sem captura visual nova nesta rodada. |
| Bloco C — referências do pacote E01-GOLD-R2 | PARCIAL | Pacote extraído em scratchpad. Lidos: 01 mandato, 02 inventário (V01–V10), 04 reconciliação, e os prints de texto e de patrimônio aprovado. Os demais prints de app ainda não foram confrontados tela a tela com a implementação; divergências V01–V08 continuam não classificadas. |
| Matriz A01–A45/EN/BM/V/T e certificação | PENDENTE | Depende de comparação tela a tela (Bloco C) e de certificação independente do Guardian MASTER. Nenhum PASS novo declarado. |
| EN06, BM09, V09 | DEPENDÊNCIA EXTERNA | Contratos e dependências ficam com a engenharia ONE DFL (Site, worker, recibos). Sem PASS artificial. |
| Candidata APK | NÃO GERADA | Sequência correta: certificação favorável → assinatura controlada → candidata → homologação física. Merge e publicação dependem do proprietário. |

### Bloco C — comparação com os mockups do pacote E01-GOLD-R2 (rodada atual)

Os 20 prints do pacote foram lidos. Quase todos são especificações em texto (mandato, inventário, reconciliação, tabelas de estados de comunicação, auditoria por tempo de vídeo). Os únicos mockups de tela são: patrimônio aprovado (lista de cards, sem tela), card "Pix aguardando conferência" (102838), prévia de estados de comunicação (102750), diagrama de rota EN16 (102807). Sem mockup de tela completo para V01–V07, a comparação de V01–V07 é por especificação, não por captura pixel a pixel.

| Item | Situação | Evidência |
|---|---|---|
| EN12/EN13 — identidade exclusiva do Pix aguardando conferência, ação "Conferir pagamento" | CORRIGIDO (código + contrato); visual não capturado nesta rodada | Mockup 102838: dourado `#BE9C52` (borda, CTA) e texto `#D9BE84`; app usava âmbar, que é a cor de avisos. Ajustado apenas o estado pendente; estado confirmado mantém verde. |
| O1 — Avisos × Atividade, semântica | PASS-CÓDIGO + contrato | Ver seção de determinação acima |
| V01–V07 | NÃO CLASSIFICADO | Especificação sem tela completa; exige captura de cada superfície. Não declarado PASS. |
| V08 — identidade e acabamento | NÃO CLASSIFICADO | Mesmo motivo; o acabamento global depende de auditoria de superfícies. |
| V09 — mensagens reais | DEPENDÊNCIA EXTERNA | Ver EN06/BM09/V09 |
| V10 — alteração de pagamento | VERIFICADO EM RODADA ANTERIOR | Ver seção V10 existente |

### Rodada de captura real (V01–V08, EN12/EN13, O1) — HEAD desta rodada

Capturas autônomas em Chromium 390px com dados representativos do emulador (não produção):

| Item | Referência (pacote E01-GOLD-R2) | Tela real | Situação |
|---|---|---|---|
| EN12/EN13 — card Pix aguardando conferência | fontes `Screenshot_20261219_102838` (dourado `#BE9C52`, CTA "Conferir pagamento") | `v_pix_real2.png`: card dourado, valor, CTA "Conferir pagamento" e link "Histórico de mensagens" | CONFORME após este ajuste; mockup mostra valor em destaque e subtítulo "Pagamento antecipado", que não foram replicados porque o subtítulo depende de dado de origem não confirmado |
| EN11 — central de mensageria integrada ao card | mesma referência (linha "Histórico de mensagens") | link adicionado no card Pix abrindo a aba Mensagens | CORRIGIDO |
| O1 — Avisos × Atividade | especificação de 19/12 | `o1_avisos_default.png`: aba Avisos abre por padrão com a ação "produtos abaixo do mínimo"; `o1_atividade.png`: histórico com "Acontecimentos" | CONFORME (semântica e rótulos) |
| V01–V07, V08 | especificações em texto e tabelas com referência de vídeo; sem tela de referência completa | não capturadas nesta rodada | NÃO CLASSIFICADO. Exige captura por superfície, ainda pendente. Não declarado PASS. |
| V09, EN06, BM09 | dependência externa | — | DEPENDÊNCIA EXTERNA ONE DFL, sem PASS |
| V10 | verificado em rodada anterior | — | ver seção própria |

Ferramentas: o pacote tem 20 imagens em `fontes/`, todas inventariadas. Não há referência visual para V01–V07 além de texto; a comparação completa dessas superfícies continua pendente de captura.

### Rodada V01–V08 — Opção A (dependência arquitetural registrada)

Determinação: manter a opção A temporariamente, sem renunciar à implementação integral da opção B. Nenhum contador artificial, fonte paralela ou ampliação de permissão de diagnóstico foi criado.

| Item | Situação | Evidência / motivo |
|---|---|---|
| V01 Histórico de comunicação | PARCIAL por dependência arquitetural | Aba Mensagens do pedido mostra consentimento, destinatário e acesso ao histórico (`components/messaging/OrderCommunicationPanel.tsx`). Contadores (Entregues, Enviada, Aguardando) e lista de estados exigem dado de estado por mensagem, hoje disponível só via diagnóstico restrito a superadmin (`readOwnerDiagnostic`, `/mais/comunicacao/pedido`). Guardian é a autoridade dos estados. |
| V02 Formulário longo | CONFORME AO CADERNO (p.24) após ajuste | "Entrega Urgente?" em "Opções adicionais" recolhível, aberto quando urgente. Commit `4d23eeca`, lab verde. CTA e ordem de blocos mantidos pelo padrão do app. |
| V03 Busca e destino temporário | NÃO VERIFICADO NESTA RODADA | Busca de clientes e locais (p.8, p.9) existe; captura do painel de destino temporário com cliente selecionado pendente. |
| V04 Rotas e conferência | PARCIAL | Resumo de saída agora tem Entregas, Total e Paradas (dados reais). Divergências restantes: Percurso (sem dado de distância confiável no fluxo de saída, não inventado), "Dinheiro disponível" (saldo transportado; o fluxo mostra "Dinheiro e troco") e Bebidas como item próprio da conferência (é condicional e agregado em Pedidos; separar exige mudança do contrato de prontidão, não visual). |
| V05 Visão operacional | PARCIAL | Relatórios mantém gráficos e filtros funcionais. Divergências de métrica (Distância, Taxas de entrega, Distribuição por origem) dependem de definição de relatório, não de ajuste visual; não alterado. |
| V06 Relacionamento e navegação | NÃO VERIFICADO NESTA RODADA | Abas Cliente/Endereço/Pedido (p.19–22) existem no detalhe; captura comparativa pendente. |
| V07 Criação de rota | SEM REFERÊNCIA NO CADERNO; padrão aplicado | Tela `rotas/nova` já segue a numeração 01–03, Lucide e destaque de seleção. Nenhuma tela de referência para comparar. |
| V08 Identidade e acabamento | TRANSVERSAL | Critério aplicado às telas acima; não é tela própria. |

#### Contrato de dados necessário para a integração definitiva de V01 (para a engenharia central)

Para cada mensagem de um pedido, o Entregas precisa receber, do Guardian e em leitura somente, os campos:
- `order_id` (ID real do pedido);
- `message_kind` (confirmação inicial, acompanhamento, em preparação, pronto, saiu para entrega, Pix, próxima parada, conclusão);
- `state` restrito ao vocabulário do Guardian: `aguardando`, `enviada`, `entregue`, `lida`, `superada`, `falha_recuperavel`, `falha_definitiva`, `incerta`;
- `updated_at` e, quando houver, `superseded_by`;
- agregados prontos por pedido: contagem por estado e flag `intervencao_necessaria`.

Regras: sem PII além do mascarado já exibido; leitura por pedido, sem consulta global; sem permissão nova de diagnóstico; estados vêm somente do Guardian. Com esse contrato, a aba Mensagens integra contadores e lista no próprio pedido, e V01 passa a CONFORME.

Correção desta rodada: as linhas anteriores que afirmam que V01–V07 não têm tela de referência estão superadas. O PDF `FREEZE DESIGN E01` (28 estados, p.3–30) contém referências para V01, V02, V03 (parcial), V04, V05, V06. Esta seção substitui a classificação anterior.

### P0 — recuperação operacional do cadastro (incidente 20/12/2026, 21:10)

Causa raiz comprovada no código:
- Uma tentativa é gravada no aparelho antes de `addDeliveries`. Quando o store recusa por número comercial já existente, a tentativa ficava gravada e nunca era liberada.
- `assertAvailable()` e `reserveDeliveryAttempt()` bloqueavam qualquer novo cadastro enquanto existisse qualquer tentativa local (bloqueio global).
- A tela de cadastro, com tentativa local, retornava só o cartão de recuperação e não renderizava o formulário; por isso não era possível corrigir o número.
- Os estados `conflict` e `uncertain` não tinham saída operacional.

Correção aplicada:
- Bloqueio global removido. Tentativas são independentes; só a mesma identidade (revisão do primeiro pedido) continua única. A unicidade do documento permanece no store (`addDeliveries` recusa duplicidade antes de gravar).
- Recusa comprovada antes da gravação (duplicidade ou lote inválido) dispara `release`, que refaz a leitura no servidor e libera somente se nenhum recibo desta tentativa existir (`deliveryAttemptNotWritten`). O original é arquivado em chave separada (`dfl:delivery-creation-released:v1:`), sem perda.
- Cartão de recuperação mostra o botão "Liberar tentativa: nenhum pedido foi gravado por ela" quando a prova existe. `conflict` e `uncertain` com gravação possível continuam preservados e não liberam.
- Formulário volta a aparecer junto com o cartão. Os campos preenchidos são mantidos após a recusa, permitindo corrigir somente o número.
- Teste legado de bloqueio global atualizado para o novo contrato (`scripts/test-delivery-creation-recovery.cjs`), com casos novos de prova de não gravação e liberação.

Validação local: `test-delivery-creation-recovery` PASS; `tsc --noEmit` OK; pre-apk 391 suítes EXIT=0.

Não validado ainda (depende de lab e de homologação física):
- Reprodução ponta a ponta do incidente real com 99Food e número duplicado.
- Reinício do aplicativo e confirmação de novos cadastros independentes.
- Liberação de uma tentativa histórica real no aparelho do proprietário.
- Unicidade entre dispositivos: a garantia depende de `assertFreshRemoteImportIds` e da leitura remota antes da gravação; a transação de escrita precisa ser confirmada no store.
- APK assinado para homologação: aguarda lab verde deste HEAD e determinação de assinatura.

Evidência do lab do HEAD `c18ee580` (P0): `chromium` success, `search-and-regression` success, `firestore-emulator` success, `Build estático isolado` success, `Vercel Preview Comments` success. A validação ponta a ponta com 99Food e número duplicado, o reinício do aplicativo e a liberação de tentativa histórica real ainda dependem de homologação física no aparelho do proprietário.
