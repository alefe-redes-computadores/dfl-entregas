# ONE — Matriz única da candidata cumulativa (24/12/2026)

**Atenção:** o estado vem do que está anotado no caderno, e parte pode estar atrasada; commit e teste citados são pista, não prova. A conferência item a item no código ainda está em andamento.

Pré-requisito do próximo deploy. Gerada a partir do caderno visual, do parecer Muse de 23/12, do mapa Ligeiro e da ordem v2.

**Como ler.** "Implementado" = há código; não quer dizer certificado nem homologado. Commit e teste são achados automaticamente pelo identificador: "—" significa que nenhum commit/teste cita o ID, não que não exista código. **Certificado por auditoria independente sobre o código atual: nenhum. Homologado pelo proprietário: nenhum.** O parecer Muse avaliou a candidata antiga (3cd0cfe3).

## Desenhos (V) e componentes (DS)

| ID | Requisito | Estado | Commit | Teste que cita o ID | Pendência / nota |
|---|---|---|---|---|---|
| DS01 | Selecionar horário | Implementado | 5da3af58, 461985ec, 76134ef6 | test-pr33-audit-contract.cjs, test-supply-360-contract.cjs | I |
| DS02 | Editar funcionamento | Implementado | 6174fc07, 461985ec, 99b9e2d6 | test-pr33-audit-contract.cjs | I (editor por dia já existente, com ícones de abertura/fechamento; conferido em tela 390 px no banco de teste local) |
| DS03 | Selecionar data | Implementado | 5da3af58, 99b9e2d6, 5ff108db | test-pr33-audit-contract.cjs | I |
| DS04 | Filtros | Implementado | e04256ec, 461985ec, d3035cf1 | test-pr33-audit-contract.cjs, test-report-calendar-periods.cjs | I (grade de duas colunas com Ontem, Este mês, Mês anterior e Personalizado em Relatórios; 24/12, conferido em tela 390 px) |
| DS05 | Selecionar endereço | Implementado | dfc1326d, bced00da, 8e0953da | test-pr33-audit-contract.cjs | I no seletor de cliente e destino (Nova e editar entrega): cartões, escolha em âmbar, busca com lista longa, "Cadastrar novo endereço", "Confirmar… |
| DS06 | Seletor pesquisável universal | Implementado | 19776f51, 659a5d42, 8e0953da | test-pr33-audit-contract.cjs | I |
| DS07 | Confirmações e avisos | Implementado | a0f69c92, 461985ec, d3035cf1 | — | I |
| DS09 | Informar valor | Implementado | 78d17afe | — | I (MoneyKeypadSheet em Nova despesa e Nova entrega; falta conferir outros campos de alta frequência) |
| DS20 | Confirmar entrega (iFood) | Parcial | — | — | P (teclado próprio para o código, 24/12; digitar não confirma a entrega no iFood; conferido em 320 e 390 px) |
| DS21 | Informar quantidade | Implementado | e04256ec | — | I (fardos e unidades avulsas juntos na movimentação, com total; 24/12) |
| DS22 | Selecionar rota | Implementado | 67f97956 | — | I (Nova entrega; demais trocas de rota pendentes) |
| DS23 | Ações do pedido | Parcial | e04256ec | — | P (compartilhar e histórico no menu do pedido, 24/12; "Cancelar" manual não existe como operação; menu conferido em 390 px) |
| DS24 | Alterar observação | Implementado | b9980edb | — | I (detalhes do pedido; ditado só onde o aparelho oferece; conferido em tela 390 px no banco de teste local) |
| DS25 | Visualizador de documento | Implementado | 6174fc07 | — | I (prévia da imagem da rota com reduzir, ampliar, salvar, enviar; conferido em tela 390 px no banco de teste local) |
| DS26 | Compartilhar rota | Implementado | 6174fc07 | — | I (prévia com identidade, copiar mensagem e enviar; conferido em tela 390 px no banco de teste local) |
| DS45 | Identificar pedido | Implementado | 13c13585 | — | I (iFood e 99Food; Keeta segue em texto porque o número comercial aceita letras hoje) |
| DS46 | Pedido duplicado | Implementado | b1abccc1 | — | I (diálogo de pedido duplicado com consultar e corrigir; recusa vinda do servidor aparece em aviso) |
| DS47 | Pedidos no mesmo destino | Implementado | c7fce324 | — | I |
| DS48 | Conferência da rota | Implementado | — | — | I (conferência de saída já existente; falta conferir na tela) |
| DS49 | Ações em lote | Parcial | — | — | P (seleção em lote em compras e clientes duplicados; sem ações em lote para pedidos) |
| DS60 | Histórico do pedido | Parcial | dfe496c6 | test-order-attempt-history.cjs | P (linha do tempo por tentativa e atalho de comunicações; 24/12) |
| DS61 | Situações financeiras | Parcial | dfe496c6 | test-order-attempt-history.cjs | P (ficha conferida com o desenho em 24/12; "Registrar recebimento" e "Não cobrar o pedido novamente") |
| DS62 | Recuperação de rascunho | Implementado | — | — | I (Ligeiro "Recuperei sua compra" com continuar ou iniciar nova, confirmando antes de apagar; 24/12) |
| DS63 | Sem conexão | Implementado | 3a6e151a | — | I (quadro "No aparelho / Espera a internet" e "Tentar novamente" sem bloquear o app; 24/12, conferido em tela 390 px) |
| DS64 | Divergência Site × Entregas | Implementado | — | — | I (comparação Site × Entregas já existente; falta conferir na tela) |
| DS65 | Identidade HML | Parcial | — | — | P (faixa, dados fictícios e código da compilação, 24/12) |
| V31 Nova entrega | Cabeçalho com atalho de seções; origem em 5 quadros (DFL, iFood, 99Food, Keeta, Site com… | Implementado (E01) | c7f9fc61 | — | I |
| V31 plataforma | 3 quadros iFood/99Food/Keeta; "Importar com Ligeiro"; identificação (número, ID… | Implementado | c7f9fc61 | — | I |
| V31B Cliente e endereço | Busca; nome; WhatsApp; endereço colável; Colar/Ditado/Localização; rua+número, bairro,… | Implementado (E01) | c7f9fc61 | — | I |
| V31C Valores, bebidas, pagamento | Bloco verde do valor; linha azul de bebidas; 4 formas em grade com selecionada marcada | Implementado | c7f9fc61 | — | I |
| V31D Observações e avançadas | Observações; "Entrega urgente"; acordeão "Opções avançadas" (teste, operacional); total +… | Implementado | c7f9fc61 | — | I |
| V31F Pedidos do Site | Cadeado; Ligeiro "Não precisa cadastrar novamente" + "Abrir pedidos do Site" | Implementado | c7f9fc61 | — | I |
| Endereço × localização (24/12) | Bairro completado conserva o ponto; rua ou número pedem nova resolução; link por texto é refeito | Implementado | este lote | — | I |
| V32 Nova rota | Nome; motoboy disponível × com rota em andamento; Ligeiro; responsável; troco inicial;… | Implementado | 73c55c6f | — | I |
| V33 Menu "Ir para seção" (revisado, colorido) | Ícone e cor por seção; só seções do contexto; fecha por seleção, toque fora, voltar ou X | Implementado | — | — | I |
| V34 Bebidas do pedido (revisado) | Busca; linha com ícone de garrafa/lata por cadastro; − quantidade +; não cadastrada em… | Implementado | — | — | I |
| V39 Ficha do produto | Saldo e equivalência em fardos; custo médio e valor; Movimentar/Comprar/Editar; mínimo e… | Implementado | 7ec48c3e | — | I (foto do laboratório conferida 24/12) |
| V40 Editar produto | Campos arredondados; embalagens; códigos e configurações recolhidos; "Salvar produto"… | Implementado | 8d227f95, f0b628ed | — | I (unidade em lista; embalagens e limites sem caixas; 24/12) |
| V41 Nova compra | Ligeiro "Recuperei sua compra"; fornecedor; produtos com último preço; custos e… | Parcial | — | — | P (conferida com o desenho em 24/12; observação visível; campos próprios do app preservados) |
| V42 Seleção | Fornecedor por categoria; produto com + | Implementado | — | — | I (24/12) |
| V43 Detalhes da compra | Valor e situação; produtos; coleta vinculada; Ligeiro; "Conferir recebimento" verde | Parcial | f0b628ed | — | P (conferida com o desenho em 24/12; compra em andamento abre o Modo mercado acima do detalhe) |
| V44 Fornecedores | Busca; linha por fornecedor com ícone de categoria; duplicados nunca fundidos… | Parcial | 3432c0d0 | — | P (conferida com o desenho em 24/12; resumo real de compras e produtos por fornecedor) |
| V45 Ficha do fornecedor | Contato/Endereço/Comprar; históricos e coletas | Parcial | 3432c0d0 | — | P (conferida com o desenho em 24/12; "Histórico de compras") |
| V46 Inteligência de preços | Produto selecionado, último preço, histórico; Ligeiro; evolução, comparação, variações;… | Parcial | b1cba16d | — | P (conferida com o desenho em 24/12; filtros junto da busca) |
| V65 | DFL Intelligence | Implementado | 3a6e151a | — | I (período e destaque do Ligeiro com os números dos Relatórios no topo; 24/12, conferido em tela 390 px) |
| V66 | Ligeiro | Parcial | — | test-r220-urgent-ux.cjs, verify-v66-balcao-haptics.cjs | P (busca própria e Atenção/Oportunidades/Histórico, 24/12; só dados reais) |
| V67 | Relatórios | Implementado | f0b628ed | verify-stock-supercirurgia-v2.cjs, verify-v67-stock-weekday.cjs | I, aguardando validação (barras por origem, temas e exportação em PDF no topo) |
| V68/V69 | Avisos e Atividade | Implementado | — | — | I, aguardando validação (busca em Avisos e em Atividade; itens resolvidos somem sozinhos) |
| V70 | Saúde do aplicativo | Implementado | 3a6e151a | — | I (dados locais, armazenamento e proteção na mesma tela da saúde dos serviços; 24/12, conferido em tela 390 px) |
| V71 | Sincronização | Parcial | — | — | P (tela própria em Mais > Diagnóstico > Sincronização, 24/12; não reenvia nada) |
| V72 | Diagnóstico | Implementado | — | verify-v72-settlement-experience.cjs | I, aguardando validação (seções e informações técnicas recolhidas) |
| V73 | Serviços | Implementado | — | verify-v73-operational-intelligence.cjs | I, aguardando validação (uma linha que abre por conexão e verificação de todos os serviços) |

Sem estado registrado no caderno (desenho não recebido ou só a família no mandato): DS08, DS10, DS11, DS12, DS13, DS14, DS15, DS16, DS17, DS18, DS19, DS27, DS28, DS29, DS30, DS31, DS32, DS33, DS34, DS35, DS36, DS37, DS38, DS39, DS40, DS41, DS42, DS43, DS44, DS50, DS51, DS52, DS53, DS54, DS55, DS56, DS57, DS58, DS59.

## HV01–HV43 (parecer Muse)

| ID | Requisito | Estado | Commit | Teste que cita o ID | Pendência / nota |
|---|---|---|---|---|---|
| HV01 | tipografia em 320 | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV02 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV03 | linguagem | A reconciliar | — | — | Muse 23/12: não conforme; falta reauditoria |
| HV04 | Mais reorganizado | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV05 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV06 | sincronização | A reconciliar | — | — | Muse 23/12: não conforme; falta reauditoria |
| HV07 | — | A reconciliar | c0c77b64 | — | Muse 23/12: não medido; falta reauditoria |
| HV08 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV09 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV10 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV11 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV12 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV13 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV14 | uso repetido cronometrado | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV15 | categorias | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV16 | zeros | A reconciliar | — | — | Muse 23/12: não conforme; falta reauditoria |
| HV17 | — | A reconciliar | — | — | Muse 23/12: não conforme; falta reauditoria |
| HV18 | reposição | A reconciliar | — | — | Muse 23/12: não conforme; falta reauditoria |
| HV19 | — | A reconciliar | — | — | sem menção individual no parecer; falta reauditoria |
| HV20 | — | A reconciliar | — | — | sem menção individual no parecer; falta reauditoria |
| HV21 | expediente em linguagem humana | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV22 | informação vazia | A reconciliar | — | — | Muse 23/12: não conforme; falta reauditoria |
| HV23 | — | A reconciliar | — | — | sem menção individual no parecer; falta reauditoria |
| HV24 | inteligência na Loja | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV25 | — | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV26 | gestão | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV27 | — | A reconciliar | — | — | sem menção individual no parecer; falta reauditoria |
| HV28 | horários | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV29 | preferências técnicas expostas | A reconciliar | — | — | Muse 23/12: não conforme; falta reauditoria |
| HV30 | plataformas no Novo pedido | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV31 | parcial | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV32 | importador | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV33 | — | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV34 | retorno e contexto | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV35 | — | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV36 | busca global e pilha de navegação em profundidade | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV37 | registro de patrimônio | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV38 | jornadas frequentes | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV39 | alertas redundantes sob volume | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV40 | evidência por família completa | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV41 | cobertura do Ligeiro | A reconciliar | — | — | Muse 23/12: parcial/conforme; falta reauditoria |
| HV42 | generalização além das superfícies percorridas. HV02 | A reconciliar | — | — | Muse 23/12: não medido; falta reauditoria |
| HV43 | utilidade | A reconciliar | — | — | Muse 23/12: não conforme; falta reauditoria |

## L01–L28 (Ligeiro)

| ID | Requisito | Estado | Commit | Teste que cita o ID | Pendência / nota |
|---|---|---|---|---|---|
| L01 | Pedido órfão/estagnado por idade no estado — P0 [PATRIMÔNIO] | A reconciliar | 6ac09cdd, 1cc95728, 03cf84ba | test-one-ligeiro-signals.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L02 | Triagem de importações e revisão ordenada por risco — P0 [PATRIMÔNIO] | A reconciliar | 03cf84ba | test-one-ligeiro-signals.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L03 | Exceção guiada de nova tentativa com prévia financeira em duas trilhas — P0 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L04 | Risco de tentativa frustrada calculado antes da saída — P0 [PATRIMÔNIO] | A reconciliar | 8386ec5c, 03cf84ba | test-one-ligeiro-signals.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L05 | Custo marginal de inserção visível ao atribuir à rota — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L06 | Janela de saída: sair agora ou esperar agrupar — P1 [PATRIMÔNIO] | A reconciliar | 8386ec5c, a20145ca, 03cf84ba | test-one-ligeiro-signals.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L07 | Sequência de preparação orientada pela janela de saída — P1 [PATRIMÔNIO] | A reconciliar | 8386ec5c, a20145ca, 03cf84ba | test-one-ligeiro-signals.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L08 | Balanceamento entre motoboys: carga, caixa e remuneração — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L09 | Uma visita, vários pedidos do mesmo destino/condomínio — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L10 | Conferência de saída orientada por risco, não por lista fixa — P1 [PATRIMÔNIO] | A reconciliar | 400383e5, 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L11 | Reconciliação assistida do acerto com explicação de divergência — P0 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L12 | Previsão de troco da rota por sequência e denominações — P0 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L13 | Fila de conferência Pix priorizada por risco operacional — P0 [PATRIMÔNIO] | A reconciliar | 03cf84ba | test-one-ligeiro-signals.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L14 | Caixa do turno por camada de certeza — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L15 | Fechamento de turno guiado por dependência — P1 [PATRIMÔNIO] | A reconciliar | 400383e5, 03cf84ba | test-one-shift-closing.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L16 | Ruptura de estoque projetada pelo ritmo da noite — P1 [PATRIMÔNIO] | A reconciliar | 6ac09cdd, 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L17 | Taxa cobrada × remuneração paga, com resíduo explicado — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L18 | Custo real por entrega e por rota, com componentes declarados — P2 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L19 | Compra agrupada por fornecedor a partir do déficit projetado — P2 [HIPÓTESE] | A reconciliar | 6ac09cdd, 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L20 | Anomalia financeira proporcional, explicada e sem acusação — P2 [PATRIMÔNIO] | A reconciliar | 03cf84ba | test-one-ligeiro-signals.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L21 | Saúde da sincronização explicada em linguagem humana — P0 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L22 | Memória do endereço com confiança graduada e proveniência — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L23 | Contato proativo proporcional, sugerido ao operador — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L24 | Diagnóstico guiado de divergência Site × Entregas — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | test-one-ligeiro-signals.cjs | Muse 23/12 não aprovou nenhum por existência de código |
| L25 | Estado vazio/erro que diagnostica a causa e mostra o próximo fato — P1 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L26 | Formulário que detecta o erro de campo antes de salvar — P2 [PATRIMÔNIO] | A reconciliar | 418cea67, 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L27 | Saúde do link de rastreamento e proteção proporcional — P2 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |
| L28 | Envelope de contexto Bão ↔ Ligeiro sem autoridade paralela — P2 [PATRIMÔNIO] | A reconciliar | 03cf84ba | — | Muse 23/12 não aprovou nenhum por existência de código |

## Ordem única v2

| ID | Requisito | Estado | Pendência / nota |
|---|---|---|---|
| OV-A1 | Entregas/fonte única de rotas e expediente: Início, Loja, cadastro, Nova rota, Inteligência e expediente respondem o… | A reconciliar | sem reauditoria desde a ordem |
| OV-A2 | Entregas/importação: duplicidade detectada (repetir #9001 não pode dar "0 duplicados"); nenhuma linha perdida em… | A reconciliar | sem reauditoria desde a ordem |
| OV-A3 | Entregas/deduplicação com revisão: fornecedores agrupados por identidade (lista e seletor), sem fundir históricos sem… | A reconciliar | sem reauditoria desde a ordem |
| OV-A4 | Entregas/Despesas com paridade de Compras: detalhe, edição e exclusão com o mesmo padrão; relatório gerado dentro do… | A reconciliar | sem reauditoria desde a ordem |
| OV-A5 | Entregas/nova tentativa alcançável: caminho visível a partir de pedido concluído/em rota, prévia cobrança × remuneração… | A reconciliar | sem reauditoria desde a ordem |
| OV-A6 | Entregas/Movimentar estoque: produto com saldo é movimentável; salvar com 0 trata como conferência sem alteração (sem… | A reconciliar | sem reauditoria desde a ordem |
| OV-A7 | Entregas/inteligência sem dado errado: nenhuma data futura como fato; destaques do mês com critério que diferencia e… | A reconciliar | sem reauditoria desde a ordem |
| OV-A8 | Site/Bão transacional: Visa/vale e variações, frete/entrega, Pix já feito, sem cartão físico, reclamação,… | A reconciliar | sem reauditoria desde a ordem |
| OV-A9 | Site/preço do Bão R$ 12 confirmado em home, busca, Bão e Admin. | A reconciliar | sem reauditoria desde a ordem |
| OV-A10 | Fonte única de horário nos dois apps, incluindo o Bão responder o status real e o Entregas ter um lugar de edição de… | A reconciliar | sem reauditoria desde a ordem |
| OV-B1 | Entregas/saúde dos serviços e Comunicação: estado por serviço ou erro acionável em linguagem operacional; itens… | A reconciliar | sem reauditoria desde a ordem |
| OV-B2 | Entregas/faixa HML fixa em qualquer superfície e rolagem. | A reconciliar | sem reauditoria desde a ordem |
| OV-B3 | Site/criativo do combo sem contato real no HML, mantendo links .invalid. | A reconciliar | sem reauditoria desde a ordem |
| OV-B4 | Alertas separando atenção atual de histórico; "0 frentes de atenção" não convive com item em atenção. | A reconciliar | sem reauditoria desde a ordem |
| OV-C1 | Site/cupom indicado onde o campo realmente está (ou campo nasce na sacola); busca por sinônimo/frase natural… | A reconciliar | sem reauditoria desde a ordem |
| OV-C2 | Contagens explicadas na tela nos dois apps (o que contam, de que período); compra futura/agendada explicada como… | A reconciliar | sem reauditoria desde a ordem |
| OV-C3 | Site/checkout sem sobreposições; Entregas/Caixa de Entrada: histórico não domina a triagem do dia e estado vazio não… | A reconciliar | sem reauditoria desde a ordem |
| OV-D1 | Semântica de cor do sistema: uma cor por significado de ação, propagada a todos os módulos (inclui interruptores,… | A reconciliar | sem reauditoria desde a ordem |
| OV-D2 | Cadastro operacional unificado (VO1): Nova entrega/Nova rota/Despesa herdam a hierarquia do cadastro de Compras… | A reconciliar | sem reauditoria desde a ordem |
| OV-D3 | Ligeiro como manifestação contextual nas superfícies silenciosas, com ação junto do score de cliente e identidade única… | A reconciliar | sem reauditoria desde a ordem |
| OV-D4 | Minha Loja com hierarquia por importância/frequência, sem zeros e indicadores repetidos; Motoboys sem excesso de… | A reconciliar | sem reauditoria desde a ordem |
| OV-D5 | Bão Gestor visível no Admin; conversa do Bão persiste após reload revalidando fatos; sacola edita personalização;… | A reconciliar | sem reauditoria desde a ordem |
| OV-D6 | Linguagem operacional: fora jargão técnico, zeros redundantes, truncamentos sem explicação ("Quantidade na unidade… | A reconciliar | sem reauditoria desde a ordem |

## Outras frentes obrigatórias

| Frente | Estado | Evidência | Pendência |
|---|---|---|---|
| Retentativas (D01–D05, herança de 21/12, taxa posterior) | Implementado e testado (suíte/CI) | ONE-RETENTATIVAS-HERANCA-20261221.md; test-redelivery-*.cjs | ensaio hospedado com o Site; acerto "taxa paga" pedido pelo Site sem contrato; mensagens adaptativas (autoridade do Guardian ONE) |
| Integração Site × Entregas hospedada (HS106) | Implementado, não exercitado | siteFetch.ts; test-site-fetch.cjs | chaves na Vercel (autorização do dono) |
| Reconciliação GPT × Claude | A reconciliar | ONE-CONVERGENCIA-GPT-20261222.md | conferir itens que dependem do Site |
| Vídeos do proprietário e VF | A reconciliar | ordem v2; caderno (VF49–VF58, VF65) | reauditoria |
| Identidade R06 e Android | A reconciliar | ONE-IDENTIDADE-R06.md | conferir no APK; assinatura preservada |
| Proteção de dados locais (Dexie, outbox única) | Implementado e testado (CI) | ONE-PERSISTENCIA-LOCAL-20261222.md | conferir em aparelho físico |
| Responsividade 320/390/430 px | Testado nas telas do laboratório | CI chromium | telas fora do laboratório sem medida |
| Desempenho instrumental | Não medido nesta candidata | — | medir antes do deploy |

## Autorizações que dependem do proprietário (agrupadas)

1. Integração protegida entre as homologações: um segredo de assinatura igual nos dois projetos (`DFL_INTEGRATION_SIGNING_SECRET`), o endereço de cada app no outro e o segredo de automação de cada HML (`DFL_SITE_HML_BYPASS_SECRET` aqui, `DFL_ENTREGAS_HML_BYPASS_SECRET` no Site).

## Gate do próximo deploy

Não publicar enquanto houver "A reconciliar" sem verificação no código, "Não implementado" sem decisão, ou desempenho sem medida.
