# E01 GOLD R2 — checklist de homologação física por módulo

Complementa `docs/E01-R2-HOMOLOGACAO.md` (roteiro de 1 passada) e `docs/E01-R2-COVERAGE.md` (matriz e auditoria A1–A40).

Legenda do status:
- **LAB** — comprovado em teste automatizado, emulador Firestore ou laboratório Chromium. Não substitui o aparelho.
- **APARELHO** — depende de toque real, tela, rede ou dados do proprietário. Só vira PASS na homologação física.

Caminhos são rotas reais do aplicativo (ex.: `/entregas/nova`).

---

## 1. Pedidos, clientes e parsers

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 1.1 | `/entregas/nova` | Criar pedido Loja com cliente existente | Cliente reutilizado, sem duplicar; endereço principal sugerido | LAB (contrato) · APARELHO |
| 1.2 | `/entregas/nova` | Trocar o destino de um pedido com nota automática | Nota automática do destino anterior é substituída; texto digitado é mantido | LAB (contrato A19) · APARELHO |
| 1.3 | `/entregas/editar?id=…` | Editar pedido Loja já numerado | Número comercial preservado | LAB (contrato) · APARELHO |
| 1.4 | `/clientes/details?id=…&addressId=…` | Registrar nota de endereço | Exige escolha explícita do destino; nota some ao trocar para outro endereço | LAB (A30) · APARELHO |
| 1.5 | `/clientes/details` | Registrar nota com a conexão lenta | Texto digitado durante o envio não é apagado | LAB (A31) · APARELHO |
| 1.6 | `/clientes/editar?id=…` | Apagar observação e salvar | Observação some e não volta após recarregar | LAB (A35) · APARELHO |
| 1.7 | `/clientes/duplicados` | Unificar dois clientes e depois desfazer | Notas de relacionamento acompanham; desfazer restaura | LAB (emulador Identity 360) · APARELHO |
| 1.8 | `/clientes/duplicados` | Marcar grupo como "Não são duplicados" | Contador "Revisões" em `/clientes` cai | LAB (A36) · APARELHO |
| 1.9 | `/clientes` | Ver destinos com "Principal" | Rótulo "Principal" aparece uma só vez | LAB (A33) · APARELHO |

## 2. Numeração automática de pedidos

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 2.1 | `/entregas/nova` | Criar pedido manual sem internet | Número AAMMDD-NNN do aparelho; sem repetir o número de outro aparelho | LAB (emulador, 6 aparelhos, 150 pedidos) · APARELHO |
| 2.2 | `/entregas/nova` | Tentar criar pedido recusado (validação) | Número não é consumido | LAB (contrato) · APARELHO |
| 2.3 | Configurações do app → reabrir | Fechar e abrir o app | Número do aparelho continua o mesmo | LAB (A23/A24) · APARELHO |
| 2.4 | `/entregas/editar` | Converter pedido de plataforma para Loja | Recebe número próprio; pedido Loja existente nunca é renumerado | LAB (contrato) · APARELHO |

## 3. Preparação, rotas e entregas

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 3.1 | `/rotas/nova` | Preencher rota, escolher motoboy, tocar "Descartar e sair" | Rascunho some; ao reabrir, campos vazios | LAB (A20) · APARELHO |
| 3.2 | `/rotas/nova` | Escolher motoboy com nome sugerido e recarregar | Sugestão de sequência é recalculada (ex.: "Rota 4" se "Rota 3" existe) | LAB (A21) · APARELHO |
| 3.3 | `/rotas/editar?id=…` | Editar rota de motoboy desativado | Salva normalmente (A38) | LAB (contrato) · APARELHO |
| 3.4 | `/` (home) | Escolher "Detalhado" e reabrir o app | Cartões continuam detalhados; pedido novo também abre detalhado | LAB (A22) · APARELHO |
| 3.5 | `/entregas/details?id=…` | Marcar itens da preparação | Progresso persiste após recarregar; "Pronto" trava os itens | LAB (togglePreparationItem) · APARELHO |
| 3.6 | `/entregas/details?id=…` | Alternar Pedido/Cliente/Mensagens | Linha do tempo visível sem entrar em Mensagens (A16–A19) | LAB (contrato) · APARELHO |
| 3.7 | `/entregas/details` com teclado aberto | Abrir teclado num campo | Barra de ações some enquanto o teclado está aberto | LAB (contrato) · APARELHO |
| 3.8 | `/motoboys/details?id=…` → rota do dia | Tocar uma rota e voltar | Volta à ficha do motoboy (A39) | LAB (contrato) · APARELHO |
| 3.9 | `/rotas?filter=…&motoboy=…` | Abrir uma rota e voltar | Filtros e busca preservados (A39) | LAB (contrato) · APARELHO |
| 3.10 | `/rotas/details` (rota finalizada) | Abrir rota já fechada | Paradas não aparecem por um instante e somem | Não corrigido (nit, ver §12) · APARELHO |

## 4. Estoque e baixa automática de bebidas (EI01)

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 4.1 | `/entregas/details` | Concluir pedido com bebida cadastrada, após 20/12/2026 (UTC) | Saída automática no estoque, uma única vez | LAB (emulador: `bev-auto:d9:sp1:1`, 24→23) · APARELHO |
| 4.2 | `/entregas/details` | Reabrir/sincronizar o mesmo pedido | Nenhuma segunda baixa | LAB (id determinístico + transação) · APARELHO |
| 4.3 | `/estoque/movimentar` | Saldo insuficiente | Alerta de saldo; sem saldo negativo; nova tentativa quando o saldo muda | LAB (unidade) · APARELHO |
| 4.4 | `/estoque/relatorios` | Ver movimentações | Baixa automática aparece com origem do pedido | APARELHO |

## 5. Supermercado e movimentações (DS01)

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 5.1 | `/estoque/compras` | Abrir modo supermercado em 320 px | Sem rolagem horizontal; progresso real; botão de código de barras com 44 px | LAB (emulador, screenshot `shop320.png`) · APARELHO |
| 5.2 | `/estoque/compras` | Ler código de barras 7894900011517 | Busca vai para "Coca-Cola 1L"; se não estiver na lista, aviso claro | LAB (emulador) · APARELHO (câmera/leitor real) |
| 5.3 | `/estoque/compras` | Editar preço de um item | Preço gravado só na compra; itens já salvos não recebem preço automático | LAB (A13–A15) · APARELHO |
| 5.4 | `/estoque/movimentar` | Registrar entrada e saída | Saldo confere com o cálculo | LAB (planStockMovement) · APARELHO |

## 6. Abastecimentos e coletas (DS06/DS07)

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 6.1 | `/abastecimentos/novo` | Registrar abastecimento | Lançamento criado; sem duplicar | APARELHO |
| 6.2 | `/abastecimentos/coletas` | Abrir coletas | Coleta vinculada ao frete; proteção `freightPosted` preservada | LAB (contrato) · APARELHO |

## 7. Frete e relacionamento bidirecional

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 7.1 | `/motoboys/acerto?id=…` | Lançar ajuste e confirmar | Aparece no acerto; sem duplicar | LAB (A37 contrato) · APARELHO |
| 7.2 | `/motoboys/acerto?id=…` | Recusa do servidor e correção do valor | Formulário liberado (A37) | LAB (contrato) · APARELHO |
| 7.3 | `/motoboys/acerto` | Cadastro com pagamento fixo | Quota de coleta não conta duas vezes | LAB (contrato V-R60) · APARELHO |

## 8. Inteligência de preços e fornecedores

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 8.1 | `/estoque/novo` | Fornecedor + produto com último preço | Preço sugerido; campo vazio nunca fica sobrescrito | LAB (EI02) · APARELHO |
| 8.2 | `/estoque/compras` | Custo efetivo (ex.: 40 pães + R$ 5) | R$ 37 / R$ 0,925 por pão | LAB (EI03/EI04) · APARELHO |
| 8.3 | `/estoque/precos` | Comparar preço de fornecedores | Ordem e diferença coerentes | APARELHO |
| 8.4 | `/estoque/fornecedores` | Cadastrar fornecedor | Sem duplicar | APARELHO |

## 9. Mensageria e histórico por pedido

Regra de fronteira: textos, políticas, envio e templates pertencem ao Guardian. Aqui só o lado Entregas.

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 9.1 | `/mais/mensageria` | Abrir central de mensageria | Estado real; nenhum envio simulado | APARELHO |
| 9.2 | `/entregas/details` → Mensagens | Ver histórico do pedido | Mensagens do pedido, na ordem certa | APARELHO |
| 9.3 | `/mais/comunicacao/pedido` | Abrir comunicação de pedido | Sem dados fictícios | APARELHO |
| 9.4 | Teste com cliente real | **Não fazer.** Sem mensagens de teste para clientes reais. | — | Proibido |

## 10. Padronização visual, desempenho e continuidade

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 10.1 | Todas as telas principais | Comparar com os conceitos aprovados (docs/ e PDF) | Mesma superfície escura, mesmos botões, sem bloco claro solto | APARELHO (não comprovado nesta sessão; ver §12) |
| 10.2 | `/` e `/entregas` | Rolar listas grandes | Sem travamento perceptível. Medido só o planejamento de baixa de bebidas: 267,8 ms → 11,5 ms (2000 pedidos) | LAB (planejamento) · APARELHO (listas) |
| 10.3 | Menu de rodapé, 320 px | Verificar barra e botões | Sem sobreposição | APARELHO (não comprovado nesta sessão, só o modo supermercado foi medido em 320 px) |
| 10.4 | Fim de dia com a tela aberta | Deixar `/relatorios` aberto até depois da meia-noite | "Hoje" vira o novo dia (A28) | LAB (contrato) · APARELHO |

## 11. Local First e proteções permanentes

| # | Caminho | Ação | Esperado | Status |
|---|---|---|---|---|
| 11.1 | Modo avião | Criar pedido, rota e nota | Tudo gravado localmente; sincroniza ao voltar a rede | LAB (contratos) · APARELHO |
| 11.2 | Atualização do APK por cima da versão atual | Instalar a candidata sobre a produção | Sessão, dados locais e assinatura preservados | APARELHO (o certificado da build anterior, 0a576a6e, foi conferido com o de produção; a candidata nova ainda precisa dessa conferência) |
| 11.3 | Relatórios | Conferir "Cancelado" | Pedido cancelado do Site não entra em venda, entrega ou ticket (A25) | LAB (teste finance-audit) · APARELHO |
| 11.4 | Acerto com valor "1.000" | Digitar troco 1.000 | Gravado como R$ 1.000 (A29) | LAB (teste) · APARELHO |

## 12. Pendências conhecidas (não são PASS)

- Visual dos módulos DS02–DS07 contra os conceitos aprovados: **não verificado** nesta sessão. Precisa de comparação na tela real.
- Itens nit da revisão de rotas e motoboys (acessibilidade de modais, fuso horário em telas de acerto, cadastro rápido de motoboy sem regra de pagamento, `/rotas/details` com colapso de paradas): **não corrigidos**.
- MASTER-R02: não localizado no repositório; não há como declarar sua aprovação.
- Parecer do Guardian MASTER: pendente.
- Dependências externas (Site e mensageria): fora deste repositório.
- Gates do proprietário: homologação física, merge e publicação em HOLD.
