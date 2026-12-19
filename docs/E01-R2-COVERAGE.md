# E01 GOLD R2 — matriz única de cobertura

Branch `claude/epic-fermat-is4y8s`. Atualizada em 2026-12-19. "Pendente não é PASS".
Legenda: **IMPL** implementado+validado (tsc + teste) · **EXISTENTE** já correto no código, auditado, sem alteração · **EXT** dependência externa (parte interna feita) · **PARCIAL** · **ABERTO** não tratado nesta rodada · **HOMOL** homologação física pendente (gate do dono).

| Item | Tema | Status | Evidência / observação |
|---|---|---|---|
| EN02 / EN24 / E01-D04 | Observação de cliente × endereço × pedido | **IMPL** | `lib/customer-relationship-notes.ts`, teste `scripts/tests/relationship-notes.test.ts`; causa raiz removida (`findOrCreateCustomer` e `nova/page.tsx` não copiam mais a observação do pedido para o cliente). Painel `CustomerRelationshipHistory` em Cliente e Detalhes. |
| EN14 / E01-D03 | Detalhes do pedido | **IMPL (visual verificado)** | Abas Pedido/Cliente/Mensagens + barra inferior Contato/Destino/Editar/Mais (menu: mensagens, cliente, copiar endereço); pendência Pix sinalizada na aba. |
| EN20 | Caixa físico / troco da rota | **EXISTENTE, verificado visualmente** | `lib/route-cash-flow.ts`, `RouteCashPulse`, checklist de saída. Exemplo do mockup (troco inicial 5, pedido 50, recebido 100) reproduzido no emulador: "Faltam R$ 45,00 em espécie", Pix previsto R$ 45,00, retorno previsto R$ 100,00. |
| EN17 / EN18 | Busca de clientes (normalização, mesclados filtrados, motivo do match) | **EXISTENTE** | `CustomerAutocomplete`. Resultados-fantasma: não reproduzido por leitura de código; **ABERTO** p/ teste de integração. |
| EN12 / EN13 / BM09 | Pix: chave copiada ≠ pago; conferência | **IMPL (visual verificado)** | Cartão âmbar com valor e botão "Conferir pagamento" nos detalhes; mesma ação por ID no alerta (linha com pedido, valor e CTA) e no cartão da parada ("Conferir Pix pendente"). Reenvio/cancelamento de lembretes: contrato do Guardian (**EXT**). |
| V10 | Troca de forma de pagamento após o pedido | **EXISTENTE** | `app/entregas/editar` (cashToPix, split, troco, bloqueio Pix do Site). Invalidação de instruções antigas: **ABERTO** (auditar). |
| EN26 / E01-D01 | Central de alertas | **PARCIAL (visual verificado)** | Seção Ações separa o que pede decisão; linha Pix mostra pedido, valor e CTA. Seção "Atividade recente" (saídas/conclusões reais de rota) implementada. |
| EN11 / BM01–BM08 / BM11 | Central de mensagens por pedido | **EXT/PARCIAL** | Infra `lib/operation/message-history.ts` + `components/messaging/*` existe; emissor/políticas pertencem ao Guardian. Aba Mensagens agora acessível nos detalhes. Contratos externos: não simulados. |
| E01-D10 / EN27 | Compartilhar com motoboy | **EXISTENTE** | `RouteAccordion`: Rota/Checklist/Dinheiro × Compacta/Orientada, prévia do texto exato, checklist em texto ou imagem. Auditoria das 4 combinações em aparelho: **HOMOL**. |
| E01-D02 | Cartão compacto/detalhado | **IMPL (verificado)** | Ações do cartão agora com rótulos visíveis (Copiar/Contato/Editar); cartão já expande para detalhes. Botão "Detalhes" visível expande o cartão (itens, observação, mensagens) e "Minimizar" recolhe; alternância Compacto/Detalhado por rota (preferência do aparelho) implementada e verificada; botão "Mapa" no cartão (paradas de um pedido) implementado. |
| EN21 | Rascunho de rota persistente | **IMPL** (sessionStorage; limpo ao salvar) | `app/rotas/nova/page.tsx`. |
| EN05 | Seções vazias na Home | **EXISTENTE** | Concluídos só renderizam com `closedRoutes.length>0`; histórico acessível. |
| E01-D05 / EN10 | Preparar pedido | **IMPL (visual + gravação verificados no emulador)** | Cartão de preparo com identidade, estado real e checklist por item (`preparation_checklist`, `lib/preparation-checklist.ts`, teste `preparation-checklist.test.ts`); não altera o fluxo Iniciar preparo/Marcar pronto. Duplo toque idempotente por chave; marcas órfãs ignoradas. |
| EN28 / V02 | Formulário de nova entrega | **PARCIAL** | Rascunho persistente + proteção de saída já existem (`delivery-form-draft`, `OperationalDraftGuard`). Reagrupamento visual por tarefa: **ABERTO** (exige validação em aparelho). |
| EN29 / V05 | Estatísticas na visão rápida | **ABERTO** | |
| EN22 / EN23 / D11 | Ferramentas de rota / checagem de saída | **ABERTO** | |
| EN01 | Duplicidade relacional de cliente | **IMPL/validado (emulador)** | Cenário `scripts/emulator-e2e/en01-one-customer-auto-number.cjs`: 2 pedidos manuais da mesma pessoa/endereço → 1 cliente, mesmo `customer_id`. Código: `findOrCreateCustomer` (fila por identidade, evidência, transação). Dados reais: **HOMOL**. |
| EN06 / EN07 / EN10 | Falhas na primeira tentativa | **EN07 e EN10 validados em emulador; EN06 EXT** | EN07: `en07-concurrent-departure.cjs` — dois aparelhos iniciando a mesma rota simultaneamente → exatamente 1 saída (`departure_operation_id` único, `departure_ready_revision`=1), o outro recebe "A rota foi atualizada…". EN10: `en10-double-tap-prepare.cjs` — triplo toque grava `preparation_started_at` uma vez, sem erro de página. EN06 (confirmação de entrega do Site) depende do Site/VPS: contrato e fila existentes não alterados; **HOMOL** com Site real. |
| EN15 / EN16 / EN25 / BM10 / BM12 | Demais itens R2 | **ABERTO** | |
| V01–V10 | Vídeo de referência | **ABERTO** | Vídeo não enviado; verificação só por leitura de código. |
| Padronização visual transversal | Loja, Mais, relatórios, vazios/erro/loading | **ABERTO** | Novos componentes usam o padrão escuro premium/Lucide/compacto. |

## Gates do dono (não executados)
Assinatura do APK · homologação física · merge · publicação. Nada foi enviado ao `main`.

## Verificação
`npx tsc --noEmit` limpo; `npx tsx scripts/tests/relationship-notes.test.ts` OK. `next build` compila; prerender falha apenas por ausência de chaves Firebase locais.

## Verificação visual (emulador local, 390px)
Início, detalhes (abas Pedido/Cliente/Mensagens), ficha do cliente, nova entrega, notificações e conferência de saída foram abertos e inspecionados. Defeitos achados e corrigidos: 'Av. Brasil' truncada; 'Principal · Principal'; '1 registros'; Pix a cobrar rotulado 'Cobrar cartão' (card de parada).

## Número do pedido manual (decisão do Guardian, opção A + RESIDUAL CLOSURE 01)
Módulos: `lib/manual-order-number.ts`, `lib/device-slot.ts`. Testes: `scripts/tests/manual-order-number.test.ts` (puro) e `scripts/test-device-slot-emulator.cjs` (Firestore real, no job `firestore-emulator`).

**Arquitetura (Local First, sem bloqueio de rede):** cada aparelho recebe UMA VEZ um *espaço de numeração* alocado por transação em `store/device_slots` (contador + mapa aparelho→espaço; idempotente por id do aparelho). Depois numera offline apenas dentro do próprio espaço, então espaços distintos nunca colidem — não há renumeração na sincronização. O login do Google já exige estar online na primeira abertura, portanto a alocação ocorre no `initData` sem atrasar nenhuma operação.
- Aparelho 1: `AAMMDD-NNN` (formato original). Demais: `AAMMDD-ANNN`, `-BNNN`… (`Z`→`AA`…). Antes de obter espaço (aparelho antigo abrindo offline pela 1ª vez após a atualização): espaço provisório aleatório persistente `AAMMDD-0XXXX-NNN`, disjunto dos espaços alocados (letras) e do espaço 1 (dígitos).
- Preservados: números do Site/plataformas (`needsManualOrderNumber`), pedidos históricos (nunca alterados), número já gravado (idempotente por id, estável em edição/sync/reprocesso). Nunca fragmento de UUID.
- Evidência (emulador real): 6 aparelhos alocando ao mesmo tempo → espaços 1..6 sem repetição nem buraco; repetição do mesmo aparelho não consome espaço; 150 pedidos numerados offline (25/aparelho) e reconciliados no Firestore → 150 números únicos, números já emitidos inalterados; documento de espaços ilegível a não-proprietário. `findDuplicateOrderNumbers` existe como diagnóstico (não renumera).
- Risco residual honesto: só o espaço provisório (1 em ~1 milhão por par de aparelhos nunca sincronizados no mesmo dia) é probabilístico; some após a primeira abertura online da versão nova. Se o localStorage do aparelho for apagado, ele recebe um espaço novo (sem reuso de números).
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
