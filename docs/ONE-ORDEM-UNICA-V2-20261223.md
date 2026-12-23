# ONE — Ordem única de correção v2 · Site 8077f4a + Entregas 3cd0cfe3 + vídeos de navegação

**Origem:** pareceres independentes de homologação de 23/12/2026 (Codein/Muse Guardian), ambos **HOLD**, mais os dois vídeos de navegação do proprietário no Entregas (6min15 + 5min36, analisados quadro a quadro em 23/12).
**Uso:** colar inteiro no Claude. **Esta v2 substitui a ordem única entregue às 12:27 de 23/12**, que ainda não tinha os achados dos vídeos — não repassar a versão antiga junto, pra não duplicar fila.
**Não é** autorização de merge/publicação. É a fila de correção para a próxima candidata de cada app, seguida de reauditoria independente item a item.
**Princípios:** ZERO FALSE GREEN · ZERO DATA LOSS · LEVEL UP — NEVER DOWN · funcionar + bonito + performático (Quality Trinity).

## O que os vídeos mudaram na fila

Os vídeos não criaram uma lista paralela: eles **confirmaram com evidência mais forte** três padrões já apontados e acrescentaram defeitos novos que sobem na ordem.

1. **Contradição de rotas abertas vira o P1 nº 1 do Entregas.** Na mesma navegação: Início "Nenhuma rota neste dia", Loja "Rotas 0 no período", cadastro "Nenhuma rota aberta", Nova rota com motoboys a "2 rotas abertas" e "1 rota aberta", Inteligência "1 rota em andamento", expediente "8 rotas abertas" — e, no segundo vídeo, resumo operacional mostrando "8 entregas" e voltando a 0. Cinco respostas pra mesma pergunta não é inconsistência visual: é fonte de verdade quebrada. O O3 do GPT fica confirmado e promovido de "investigação" a defeito.
2. **Assimetria de capacidade entre registros irmãos** (novo): Compras detalha e corrige; Despesas só mostra resumo truncado e lixeira, sem detalhe nem edição — e a ação de relatório de Despesas quebra no aparelho ("O navegador bloqueou a janela do relatório" + seletor de navegador do Android).
3. **Duplicidade em massa** (novo): mesmo fornecedor repetido várias vezes na lista e no seletor de compra, cada cópia com histórico próprio; Equipe × Motoboys duplicam as mesmas pessoas em duas gestões com contadores divergentes.
4. **Configuração duplicada** (novo): horários e preferências editáveis dentro da Loja e de novo em Preferências, com resumos repetidos — duas fontes de edição pra mesma regra.
5. **Data futura apresentada como fato** (novo, vídeo 2): "clientes sem pedido há 30 dias" exibindo último pedido em data futura.
6. **Cor primária sem semântica** (novo, foco visual do mandato): mesma ação em seis cores conforme o módulo — dourado (Compras/Fornecedores), rosa (Despesas/iFood), azul (Criar rota, Conferência de estoque), verde (expediente/Continuar), roxo (filtro, Equipe, interruptor de horários, botão de importar). Semântica de cor é sistema, não gosto por tela.

## Leitura transversal — as raízes comuns aos dois apps

1. **Número que não reconcilia.** Site: Bão R$ 11 × R$ 12 confirmado; Promoções 2 × 8; /hml 14 × conta 12. Entregas: rotas abertas 0/1/3/8 conforme a tela; troco R$ 30 exibido como R$ 20; contadores de Equipe × Motoboys divergentes; data futura na inteligência. Regra: todo número tem fonte única e declara período/estado que conta; divergência entre superfícies é defeito, não cosmético.
2. **Horário/configuração sem fonte única.** Site: header, rodapé, Admin e Bão contam histórias diferentes. Entregas: expediente "não comprovado" convivendo com rotas abertas, e horário editável em Loja e Preferências. Uma autoridade só, consumida por todas as superfícies.
3. **Inteligência ainda não é pele.** Bão cai em busca de cardápio nas intenções transacionais e expõe metadados algorítmicos ao cliente. Ligeiro aparece na busca e no detalhe do pedido, mas silencia em Despesas, Fornecedores, Preços, Equipe, Motoboys, Saúde, Diagnóstico e na maior parte da gestão; DFL Intelligence segue identidade separada, sem a pele do Ligeiro; score de cliente aparece sem ação contextual junto.
4. **Isolamento HML vazando na apresentação.** Site: criativo do Combo Apruma exibe contato aparentemente real no HML. Entregas: "servidor real"/"pedidos reais" em HML e faixa de homologação que some ao rolar.

## Fila de correção — nesta ordem

### Bloco A · Confiança operacional e financeira (P1)
- [ ] Entregas/fonte única de rotas e expediente: Início, Loja, cadastro, Nova rota, Inteligência e expediente respondem o mesmo número pro mesmo período/estado, cada superfície declarando o recorte que conta; aviso de cadastro nomeia a rota existente ou a ausência real, com ação. Expediente sem linguagem de auditoria interna ("não comprovado") e reconciliado com a operação visível.
- [ ] Entregas/importação: duplicidade detectada (repetir #9001 não pode dar "0 duplicados"); nenhuma linha perdida em silêncio (Keeta 5→4); troco íntegro (R$ 30 nunca vira R$ 20); origem/cliente/endereço/pagamento reconhecidos ou pedidos, nunca inventados; sem fusão automática.
- [ ] Entregas/deduplicação com revisão: fornecedores agrupados por identidade (lista e seletor), sem fundir históricos sem confirmação explícita; Equipe e Motoboys como uma gestão de pessoas com visões, não dois cadastros.
- [ ] Entregas/Despesas com paridade de Compras: detalhe, edição e exclusão com o mesmo padrão; relatório gerado dentro do app, sem depender de janela do navegador.
- [ ] Entregas/nova tentativa alcançável: caminho visível a partir de pedido concluído/em rota, prévia cobrança × remuneração nas duas trilhas, histórico preservado, replay sem duplicar visita/lançamento.
- [ ] Entregas/Movimentar estoque: produto com saldo é movimentável; salvar com 0 trata como conferência sem alteração (sem erro vermelho); histórico reconcilia.
- [ ] Entregas/inteligência sem dado errado: nenhuma data futura como fato; destaques do mês com critério que diferencia e leitura do porquê importa.
- [ ] Site/Bão transacional: Visa/vale e variações, frete/entrega, Pix já feito, sem cartão físico, reclamação, elogio+sugestão e comparação mantendo restrições respondidos da autoridade vigente ou escalados sem inventar; zero metadado algorítmico na conversa do cliente.
- [ ] Site/preço do Bão R$ 12 confirmado em home, busca, Bão e Admin.
- [ ] Fonte única de horário nos dois apps, incluindo o Bão responder o status real e o Entregas ter **um** lugar de edição de horários/preferências (o outro vira leitura com atalho, não segunda fonte).

### Bloco B · Isolamento e saúde (P1)
- [ ] Entregas/saúde dos serviços e Comunicação: estado por serviço ou erro acionável em linguagem operacional; itens verificados não seguem "Não verificado"; diagnóstico sem IDs técnicos pro operador; nenhuma referência a "servidor real"/"pedidos reais" em HML.
- [ ] Entregas/faixa HML fixa em qualquer superfície e rolagem.
- [ ] Site/criativo do combo sem contato real no HML, mantendo links .invalid.
- [ ] Alertas separando atenção atual de histórico; "0 frentes de atenção" não convive com item em atenção.

### Bloco C · Reconciliação e descoberta (P2)
- [ ] Site/cupom indicado onde o campo realmente está (ou campo nasce na sacola); busca por sinônimo/frase natural ("refrigerante", "hamburguer sem cebola", "x salda") sem retornar 0 havendo produto.
- [ ] Contagens explicadas na tela nos dois apps (o que contam, de que período); compra futura/agendada explicada como futura, não "aguardando ação" genérico.
- [ ] Site/checkout sem sobreposições; Entregas/Caixa de Entrada: histórico não domina a triagem do dia e estado vazio não ocupa a tela inteira sem ação útil dominante.

### Bloco D · Pele e acabamento (P2/P3, sem regredir o GOLD)
- [ ] **Semântica de cor do sistema:** uma cor por significado de ação, propagada a todos os módulos (inclui interruptores, botões de importar/conferir e identidade visual das plataformas no importador — Auto/iFood/99Food/Keeta reconhecíveis).
- [ ] **Cadastro operacional unificado (VO1):** Nova entrega/Nova rota/Despesa herdam a hierarquia do cadastro de Compras (referência), em vez de formulários longos de blocos empilhados.
- [ ] Ligeiro como manifestação contextual nas superfícies silenciosas, com ação junto do score de cliente e identidade única com a DFL Intelligence; seletor de endereço dentro do DNA visual (sem folha branca nativa).
- [ ] Minha Loja com hierarquia por importância/frequência, sem zeros e indicadores repetidos; Motoboys sem excesso de blocos; toasts que não cobrem o título a cada toque.
- [ ] Bão Gestor visível no Admin; conversa do Bão persiste após reload revalidando fatos; sacola edita personalização; retiradas completas no modal.
- [ ] Linguagem operacional: fora jargão técnico, zeros redundantes, truncamentos sem explicação ("Quantidade na unidade exibida: 100") e IDs expostos.

## Preservar — referências GOLD, não regredir
Site: home, modal com retirada auditável, 404, Admin HML, abertura contextual do Bão, estado vazio seguro.
Entregas: cadastro e lista de Compras (inteligência de estoque dentro do item), Inteligência de preços com confiança declarada, relacionamento de cliente e score explicável, movimentação e conferência de estoque, Preferências com regras em vigor, editor de horários por dia, detalhe do pedido com Ligeiro, conferência de saída, acerto que explica divergência, triagem que exige confirmar origem sem fabricar número, rascunho recuperável, busca do Ligeiro.

## Aceite para reauditoria
Nova candidata de cada app com SHA exibido em tela + Blocos A e B fechados **com evidência em tela** (não relato de código) + responsividade medida (320/390/430) e performance instrumental nos dois — hoje não verificadas, não declarar PASS sem medir. Aí o Codein revalida item a item: AUD-01–13 (Site), HV01–43 e L01–28 (Entregas), os achados dos dois vídeos e os desta ordem, marcando cada um como corrigido, persistente, regredido ou não rechecado, e emite GO/HOLD por dimensão. Compatibilidade Site × Entregas e autorização do proprietário seguem como gates de produção.
