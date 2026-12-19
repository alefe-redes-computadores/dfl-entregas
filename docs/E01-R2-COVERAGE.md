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
| E01-D02 | Cartão compacto/detalhado | **IMPL (verificado)** | Ações do cartão agora com rótulos visíveis (Copiar/Contato/Editar); cartão já expande para detalhes. Botão "Detalhes" visível expande o cartão (itens, observação, mensagens) e "Minimizar" recolhe; alternância Compacto/Detalhado por rota (preferência do aparelho) implementada e verificada; botão "Mapa" no cartão: **ABERTO** (Destino já existe nos detalhes e na barra). |
| EN21 | Rascunho de rota persistente | **IMPL** (sessionStorage; limpo ao salvar) | `app/rotas/nova/page.tsx`. |
| EN05 | Seções vazias na Home | **EXISTENTE** | Concluídos só renderizam com `closedRoutes.length>0`; histórico acessível. |
| E01-D05 / EN10 | Preparar pedido | **IMPL (visual + gravação verificados no emulador)** | Cartão de preparo com identidade, estado real e checklist por item (`preparation_checklist`, `lib/preparation-checklist.ts`, teste `preparation-checklist.test.ts`); não altera o fluxo Iniciar preparo/Marcar pronto. Duplo toque idempotente por chave; marcas órfãs ignoradas. |
| EN28 / V02 | Formulário de nova entrega | **PARCIAL** | Rascunho persistente + proteção de saída já existem (`delivery-form-draft`, `OperationalDraftGuard`). Reagrupamento visual por tarefa: **ABERTO** (exige validação em aparelho). |
| EN29 / V05 | Estatísticas na visão rápida | **ABERTO** | |
| EN22 / EN23 / D11 | Ferramentas de rota / checagem de saída | **ABERTO** | |
| EN01 | Duplicidade relacional de cliente | **Hipótese investigada, não reproduzida (leitura)** | `findOrCreateCustomer`: fila por identidade (nome+endereço), revalidação de seleção explícita, evidência de identidade, vínculo de destino temporário em transação, `activeCustomer` (`!merged_into`). Sem causa demonstrável; **HOMOL** com dados reais. |
| EN06 / EN07 / EN10 | Falhas na primeira tentativa | **Hipótese investigada, não reproduzida (leitura de código)** | Saída da rota (`startRoute`): transação atômica, id de tentativa, verificação por leitura do servidor, tolerância a avanço só de revisão, conflito tipado. Em emulador Firebase local (conta de dono de teste), a saída da rota funcionou na primeira tentativa (started_at + departure_operation_id gravados; 401 do Site esperado sem backend e tratado com fallback). Sem causa raiz demonstrável → **HOMOL** em aparelho/Firebase real. EN10 (preparo) não auditado a fundo. |
| EN15 / EN16 / EN25 / BM10 / BM12 | Demais itens R2 | **ABERTO** | |
| V01–V10 | Vídeo de referência | **ABERTO** | Vídeo não enviado; verificação só por leitura de código. |
| Padronização visual transversal | Loja, Mais, relatórios, vazios/erro/loading | **ABERTO** | Novos componentes usam o padrão escuro premium/Lucide/compacto. |

## Gates do dono (não executados)
Assinatura do APK · homologação física · merge · publicação. Nada foi enviado ao `main`.

## Verificação
`npx tsc --noEmit` limpo; `npx tsx scripts/tests/relationship-notes.test.ts` OK. `next build` compila; prerender falha apenas por ausência de chaves Firebase locais.

## Verificação visual (emulador local, 390px)
Início, detalhes (abas Pedido/Cliente/Mensagens), ficha do cliente, nova entrega, notificações e conferência de saída foram abertos e inspecionados. Defeitos achados e corrigidos: 'Av. Brasil' truncada; 'Principal · Principal'; '1 registros'; Pix a cobrar rotulado 'Cobrar cartão' (card de parada).
