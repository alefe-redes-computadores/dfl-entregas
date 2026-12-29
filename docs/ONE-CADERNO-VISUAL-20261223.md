# Caderno visual do proprietário (23/12/2026) — referência vinculante

Imagens são piso mínimo. Muda-se a estrutura (e componentes, regra ou arquitetura quando preciso).
**Ícones das plataformas continuam os atuais.** Tela ou opção não desenhada é refeita no mesmo padrão, sem sumir.
Campos, regras de estoque, permissões e contratos comerciais existentes são preservados.

## Lote 1 (20 imagens) — Área 01 (cadastro) e Área 02 (estoque e abastecimento)

Estado: N = não implementado · P = parcial · I = implementado aguardando certificação.

| Desenho | Conteúdo essencial | Estado |
| --- | --- | --- |
| V31 Nova entrega | Cabeçalho com atalho de seções; origem em 5 quadros (DFL, iFood, 99Food, Keeta, Site com cadeado); canal Loja/WhatsApp; modalidade em pílulas; "Selecionar rota"; cliente; endereço; valor; linha "Bebidas do pedido"; pagamento Pix/Dinheiro/Cartão + dividir; observações | I (vale o "Formulário" do E01 aprovado pelo dono em 24/12; reconciliado em 29/12) |
| V31 plataforma | 3 quadros iFood/99Food/Keeta; "Importar com Ligeiro"; identificação (número, ID complementar, conferida, mais de um pedido); modalidade Entrega DFL/Retirada/pela plataforma; subsídio; faixa "Pago pela plataforma"; urgente | I |
| V31B Cliente e endereço | Busca; nome; WhatsApp; endereço colável; Colar/Ditado/Localização; rua+número, bairro, cidade fixa, complemento; "Conferir localização" | I (mesma aprovação de 24/12; campo próprio de complemento aguarda o dono) |
| V31C Valores, bebidas, pagamento | Bloco verde do valor; linha azul de bebidas; 4 formas em grade com selecionada marcada | I |
| V31D Observações e avançadas | Observações; "Entrega urgente"; acordeão "Opções avançadas" (teste, operacional); total + um só botão amarelo "Cadastrar pedido" | I |
| V31F Pedidos do Site | Cadeado; Ligeiro "Não precisa cadastrar novamente" + "Abrir pedidos do Site" | I |
| V32 Nova rota | Nome; motoboy disponível × com rota em andamento; Ligeiro; responsável; troco inicial; "Criar rota" amarelo | I |
| V33 Menu "Ir para seção" (revisado, colorido) | Ícone e cor por seção; só seções do contexto; fecha por seleção, toque fora, voltar ou X | I |
| V34 Bebidas do pedido (revisado) | Busca; linha com ícone de garrafa/lata por cadastro; − quantidade +; não cadastrada em acordeão; unidades; "Confirmar bebidas" azul | I |
| V39 Ficha do produto | Saldo e equivalência em fardos; custo médio e valor; Movimentar/Comprar/Editar; mínimo e meta; linhas de navegação | I (foto do laboratório conferida 24/12) |
| V40 Editar produto | Campos arredondados; embalagens; códigos e configurações recolhidos; "Salvar produto" verde | I (unidade em lista; embalagens e limites sem caixas; 24/12) |
| V41 Nova compra | Ligeiro "Recuperei sua compra"; fornecedor; produtos com último preço; custos e observações; total; "Revisar compra" amarelo | I (fornecedor, último preço, custos, total e "Revisar compra"; 25/12, conferido em tela 390 px) |
| V42 Seleção | Fornecedor por categoria; produto com + | I (24/12: categorias com "Ver fornecedores"; produto com ícone e +; custo só quando conhecido) |
| V43 Detalhes da compra | Valor e situação; produtos; coleta vinculada; Ligeiro; "Conferir recebimento" verde | I (valor, situação, produtos, Ligeiro e conferência; 25/12, conferido em tela 390 px) |
| V44 Fornecedores | Busca; linha por fornecedor com ícone de categoria; duplicados nunca fundidos automaticamente | I (lista por categoria com ícone, busca e filtros; 25/12, conferido em tela 390 px contra o desenho) |
| V45 Ficha do fornecedor | Contato/Endereço/Comprar; históricos e coletas | I (atalhos e linhas com ícone como no desenho; 25/12, conferido em tela 390 px) |
| V46 Inteligência de preços | Produto selecionado, último preço, histórico; Ligeiro; evolução, comparação, variações; sem "melhor preço" sem base comparável | I (produto selecionado, último preço, Ligeiro, evolução, comparação e variações; 25/12, conferido em tela 390 px) |

## Determinações VF49–VF58

VF49 seletor de endereço no padrão do app · VF50 coerência temporal da inteligência de clientes (2026 é o ano corrente: conferir a data completa antes de chamar de erro) · VF51 destaques comerciais acionáveis · VF52 movimentação zerada × conferência sem alteração (I) · VF53 avisos não cobrem o cabeçalho · VF54 Caixa de Entrada vazia enxuta · VF55 contadores oscilando entre 8 e 0 · VF56 hierarquia das ações primárias · VF57 equivalências de embalagens · VF58 confiabilidade das previsões de abastecimento.

Lotes das demais áreas (03, 04, 05) ainda não recebidos.

Nova entrega (23/12/2026): aplicados menu de seções, seções sem caixa, origem com atalho do Site, modalidade em pílulas visíveis, bebidas em linha e folha com ícones, pagamento em grade com "Dividido", urgência, avançadas e botão único com total. Faltavam em V31/V31B o seletor de rota e o bloco de endereço.

24/12/2026: confrontado com as pranchas coloridas do caderno (o dono recusou o esboço cinza do pacote AREA01 como referência visual). Aplicados: DFL primeiro na origem, rota em linha verde, endereço em caixa de texto com rua, número e bairro, "Conferir localização" reunindo o link manual, observações em caixa de texto, marca no pagamento escolhido e campos arredondados. Diferença mantida: o desenho separa "Complemento e referência" no endereço; o app guarda esse texto em Observações (um campo só, sem dado novo). Aguarda confirmação do dono.

**NOVA ENTREGA — referência aprovada (24/12/2026, dono):** o "Formulário" do Freeze Design E01 (adendo R2, página 34) é a referência visual vigente, complementado pelas pranchas AREA01 (conteúdo e comportamento). Substitui a composição por blocos coloridos das linhas V31B–V31D acima; o HOLD do mesmo dia está encerrado. Implementado em Nova entrega e alinhado em Editar pedido: cliente em linha, cartão de destino com os campos recolhidos, Pedido, Pagamento em pílulas, rota, "Opções adicionais" e rodapé com Total e botão verde. Nada foi removido: o que o desenho não mostra fica recolhido ou na posição equivalente. Os commits anteriores não foram revertidos.

**Endereço e localização (24/12/2026, dono):** o endereço textual é o dado; o ponto é preso ao endereço em que foi obtido (`lib/operation/resolved-location.ts`). Completar bairro ou complemento conserva o ponto; mudar rua ou número pede nova resolução, e voltar ao original o recupera. Link montado só pelo texto é refeito quando o texto muda. Coberto por `scripts/test-one-resolved-location.cjs`. O vínculo entre ponto e endereço acompanha o rascunho, também na edição.

**Paridade cadastro × edição (24/12/2026, dono):** a edição usa o mesmo seletor de rota do cadastro (mantém o vínculo histórico de rota fechada, o aviso de reassociação e a escolha entre este pedido ou a parada toda), o mesmo "Opções adicionais" e os mesmos campos de contato e valor.

**Verificações externas ainda abertas:** busca de endereço com a API real no celular (resultados sem bairro ou sem número); homologação física do APK; ensaio das retentativas Site ↔ Entregas nas duas HML.

## Lote 2 — componentes transversais (DS)

Cada DS é a base única do app para aquela função; as cópias locais devem migrar para ela. Regras do dono valem aqui também: ícones das plataformas continuam os atuais; opção que existe no app e não foi desenhada entra no mesmo padrão. Estado: N = não iniciado.

| Ref | Componente | Estrutura exigida | Estado |
|---|---|---|---|
| DS01 | Selecionar horário | hora e minuto digitáveis com setas; minutos rápidos 00/15/30/45; −30…+30 min; horário selecionado; botão azul "Confirmar horário". Substitui todos os seletores de hora (compras, coletas, expediente, especiais, registros). | I |
| DS02 | Editar funcionamento | dias S T Q Q S S D marcáveis; Abertura (sol) e Fechamento (lua) que abrem o DS01; intervalos rápidos; aviso de virada da meia-noite; "Salvar horários" verde. | I (editor por dia já existente, com ícones de abertura/fechamento; conferido em tela 390 px no banco de teste local) |
| DS03 | Selecionar data | Hoje/Ontem/Amanhã; data selecionada em destaque; calendário; "Digitar data manualmente"; "Confirmar data". Data real do aparelho/operação. | I |
| DS04 | Filtros | período em grade 2 colunas (Hoje, Ontem, 7 dias, Este mês, Mês anterior, Personalizado); Categoria e Ordenação em linhas; Limpar/Aplicar. Filtro pertence à página, não vaza para outra. | I (grade de duas colunas com Ontem, Este mês, Mês anterior e Personalizado em Relatórios; 24/12, conferido em tela 390 px) |
| DS05 | Selecionar endereço | busca; endereços do cliente como cartões (selecionado em laranja); "Cadastrar novo endereço"; "Confirmar endereço". Substitui o seletor branco genérico. | I no seletor de cliente e destino (Nova e editar entrega): cartões, escolha em âmbar, busca com lista longa, "Cadastrar novo endereço", "Confirmar endereço"; falta conferir na tela e os demais seletores de endereço |
| DS06 | Seletor pesquisável universal | ícone e cor por entidade, busca, lista com marcação, "Cadastrar …", "Confirmar seleção". Fornecedores, produtos, clientes, responsáveis, categorias, motoboys. | I |
| DS07 | Confirmações e avisos | diálogo com ícone âmbar, ação segura em azul e destrutiva em vermelho; aviso discreto verde que não cobre cabeçalho, teclado nem ações. | I |
| DS09 | Informar valor | teclado próprio com 00, atalhos R$ 10/20/50/100 e "Confirmar valor". Para operações de alta frequência, não para todo campo. | I (MoneyKeypadSheet em Nova despesa e Nova entrega; falta conferir outros campos de alta frequência) |
| DS20 | Confirmar entrega (iFood) | selo da plataforma, casas do código, teclado próprio, aceita zero à esquerda, impede confirmação dupla; digitar não significa validado. Quantidade de dígitos segue o contrato real. | I (teclado próprio em 24/12; selo do iFood e casas do código em 29/12; confirmação no iFood depende de integração) |
| DS21 | Informar quantidade | fardos + unidades avulsas, equivalente total; mesma base para kg, litros, caixas, pacotes e frações. | I (fardos e unidades avulsas juntos na movimentação, com total; 24/12) |
| DS22 | Selecionar rota | busca; "em montagem" (selecionada em verde, "Consultar destinos relacionados") separado de "em andamento"; Ligeiro; "Criar nova rota"; "Utilizar rota selecionada". | I (Nova entrega; demais trocas de rota pendentes) |
| DS23 | Ações do pedido | editar, alterar rota, mensagem, compartilhar, histórico; "Cancelar pedido" separado, conforme estado e permissão. | P (compartilhar e histórico no menu do pedido, 24/12; "Cancelar" manual não existe como operação; menu conferido em 390 px) |
| DS24 | Alterar observação | edição rápida com Ditado e Colar; "Salvar alteração". | I (detalhes do pedido; ditado só onde o aparelho oferece; conferido em tela 390 px no banco de teste local) |
| DS25 | Visualizador de documento | Reduzir, Ampliar, Salvar, Enviar; não move a página atrás. | I (prévia da imagem da rota com reduzir, ampliar, salvar, enviar; conferido em tela 390 px no banco de teste local) |
| DS26 | Compartilhar rota | prévia com identidade DFL e paradas; "Copiar mensagem" e "WhatsApp". | I (prévia com identidade, copiar mensagem e enviar; conferido em tela 390 px no banco de teste local) |
| — | Cliente e endereço | busca única; filtros por origem; cliente expansível com endereços e relacionamento; aviso do Ligeiro quando há mais de um endereço; "Utilizar cliente e endereço". | N |

Detalhes adicionais do lote 1 vistos no lote 2: V33 tem subtítulo "Acesso rápido às informações do pedido"; V31D mostra Opções avançadas com "Registro de teste" e "Registro operacional" como linhas com marcação; V34 confirmado.

Lote 3 (12 imagens, V31B, V31C, V31 adaptativa, V32, V39–V46): repetições do lote 1, sem mudança de requisito. Determinação do dono: repetida ou inferior é ignorada; vale a versão mais completa.

## Lote 4 (20 imagens: DS47–DS49, DS60–DS65, transições, V65–V73) e regras do dono

Ainda não recebidos como desenho: DS27–DS46 (só o índice parcial DS38–DS44: campos, validação, rascunhos, teclado e safe-area, listas, cronologias, responsividade) e DS50–DS59.

Regras digitadas pelo dono: **o desenho da tela "Mais" (V74) é inferior ao atual e fica de fora** (decisão expressa; frase do dono: "Em alguns desses print, como o da tela mais, ela tá inferior. Então você pode desconsiderar que a gente já tinha melhorado ela". Alcance: só o desenho; a reformulação da página Mais (EN02/HV04) continua obrigatória); **os menus inferiores diferentes que aparecem em alguns prints são desconsiderados** (a barra inferior segue a evolução já em curso); print repetido ou inferior é ignorado.

| Ref | Superfície | Estrutura exigida | Estado |
|---|---|---|---|
| DS47 | Pedidos no mesmo destino | cartão por pedido (plataforma, número, ID, "Formato completo", editar/excluir); adicionar outro; Ligeiro preserva dados individuais | I |
| DS48 | Conferência da rota | contador e barra; itens marcáveis (pedidos, bebidas, troco, destinos); "Concluir conferência" só completo; regras existentes preservadas | I (conferência de saída com contador, itens marcáveis e início só completo; 25/12, conferido em tela 390 px) |
| DS49 | Ações em lote | contagem, selecionados, só ações compatíveis com todos | I (compras, clientes duplicados e, desde 25/12, vários pedidos sem rota para uma rota, conferido em tela 390 px no banco de teste local) |
| DS60 | Histórico do pedido | linha do tempo por tentativa, sem sobrescrever; atalho de comunicações | I (conferido com o texto do desenho em 29/12; imagem fora do repositório) |
| DS61 | Situações financeiras | pedido original, nova tentativa e remuneração do motoboy separados | I (pedido original, nova tentativa e motoboy separados; conferido com o texto em 29/12) |
| DS62 | Recuperação de rascunho | Ligeiro; "Continuar compra" / "Iniciar nova" sem apagar em silêncio | I (Ligeiro "Recuperei sua compra" com continuar ou iniciar nova, confirmando antes de apagar; 24/12) |
| DS63 | Sem conexão | o que segue local × o que espera internet; "Tentar novamente"; não bloquear o app inteiro | I (quadro "No aparelho / Espera a internet" e "Tentar novamente" sem bloquear o app; 24/12, conferido em tela 390 px) |
| DS64 | Divergência Site × Entregas | valores lado a lado; "Revisar configurações"; nada muda sozinho | I (comparação Site × Entregas já existente; falta conferir na tela) |
| DS65 | Identidade HML | faixa de ambiente, versão, compilação, dados de teste | I (faixa, revisão, compilação e dados fictícios; conferido com o texto em 29/12) |
| — | Transições | 100–280 ms, sem sombras residuais nem saltos | N |
| V65 | DFL Intelligence | período; destaque do Ligeiro com números confirmados; análises por tema | I (período e destaque do Ligeiro com os números dos Relatórios no topo; 24/12, conferido em tela 390 px) |
| V66 | Ligeiro | busca; Atenção/Oportunidades/Histórico; só o que a operação real indicar | I (busca e abas Atenção/Oportunidades/Histórico; 25/12, conferido em tela 390 px) |
| V67 | Relatórios | período; pedidos por origem em barras; Ligeiro; temas; exportação sem pop-up | I, aguardando validação (barras por origem, temas e exportação em PDF no topo) |
| V68/V69 | Avisos e Atividade | abas, busca, filtros; erro antigo recuperado não vira problema atual | I, aguardando validação (busca em Avisos e em Atividade; itens resolvidos somem sozinhos) |
| V70 | Saúde do aplicativo | estados inicial/saudável/atenção; "Verificar agora" | I (dados locais, armazenamento e proteção na mesma tela da saúde dos serviços; 24/12, conferido em tela 390 px) |
| V71 | Sincronização | pendente/enviando/confirmada; local × envio × confirmação, conforme a arquitetura real | I (tela própria de Sincronização, aparelho → confirmação; 25/12, conferido em tela 390 px) |
| V72 | Diagnóstico | resumo, seções e informações técnicas recolhidas | I, aguardando validação (seções e informações técnicas recolhidas) |
| V73 | Serviços | um acordeão por conexão; Ligeiro só com divergência ou falha | I, aguardando validação (uma linha que abre por conexão e verificação de todos os serviços) |

## Lote 5 (6 imagens) e mandato "Transversal Experience, Design System & Operational Intelligence Gold"

Mandato em `ONE-MANDATO-TRANSVERSAL-EXPERIENCE-GOLD-20261223.md`. Novos: DS45 e DS46 (DS26 e DS47–DS49 já registrados).

| Ref | Superfície | Estrutura exigida | Estado |
|---|---|---|---|
| DS45 | Identificar pedido | plataforma; número em casas (iFood 4 + ID 8; Keeta 4; 99Food 6); colar; teclado próprio; preserva zeros. Conferir prefixos, importadores e histórico antes de restringir; formato completo não é validação | I (iFood e 99Food; Keeta segue em texto porque o número comercial aceita letras hoje) |
| DS46 | Pedido duplicado | Ligeiro "Já existe um pedido com essa identificação"; registro encontrado; corrigir número, consultar o existente, voltar | I (diálogo de pedido duplicado com consultar e corrigir; recusa vinda do servidor aparece em aviso) |

## VF65 — Diagnóstico que não respondia a todas as verificações (homologação física do dono, 23/12/2026)

Causas encontradas no código: (1) não havia execução completa; a consulta de serviços só tem fonte para parte das nove áreas e as demais ficavam sem explicação individual; (2) "Verificar serviços" ignorava o toque em silêncio quando havia consulta recente ou espera após falha; (3) consultas da fila de recuperação sem limite de espera.

Correção: "Verificar tudo" em Diagnóstico (15 itens), progresso real, estado final por item, limite por item, cancelar, tentar novamente individual, nunca declara saúde com item sem resultado. Só leitura. Áreas sem fonte autorizada aparecem como "Sem verificação possível" com o motivo: isso é limitação real da fonte, não foi contornada. Reconciliação com V70–V73 e homologação do Muse e física: pendentes.

## Página Mais — as duas propostas (registro de 24/12/2026)

| Proposta | Imagem | Decisão | Evidência |
| --- | --- | --- | --- |
| 1ª: "Mais – refinamento visual R2" | upload b4288b06 (e a19b68f2) | aprovada; piso da reformulação | dono, 24/12: "A primeira foi aprovada e deveria orientar a implementação". Confirmado pelo dono em 24/12: a tela R2 e o menu inferior dessas duas imagens "são esses exatamente" o piso; pode superar, não ficar abaixo |
| 2ª: V74 "Mais" | upload d13375ca (só o começo aparece) | recusada como desenho | dono, 24/12: "A segunda, mais substancial, ficou inferior e incompleta" |

A recusa da 2ª não revoga a 1ª nem a reformulação obrigatória (EN02/HV04).

## Navegação e refinamento R2 (ordem do dono de 24/12/2026, "Navigation & Visual Refinement Gold")

O refinamento R2 (imagem a19b68f2) vale como piso também para o menu inferior e para as demais superfícies; a orientação anterior de ignorar menus divergentes não rejeita o R2. Arquitetura e destinos não mudam.

| Item | Estado |
| --- | --- |
| Menu inferior: traço fino, rótulos leves, botão central na linha dos ícones, ativo em círculo | I, aguardando conferência nas cinco larguras |
| Folha "Adicionar": opções em linhas, sem caixas coloridas | I, aguardando conferência |
| Atalhos do Estoque e telas vazias sem caixas | I, aguardando conferência |
| Loja, Compras, Relatórios e demais componentes compartilhados na linguagem R2 | P |

## 24/12 (noite): compras, fornecedores e preços (V41, V43–V46)

- V41 Nova compra: fornecedor, produtos, "Custos adicionais", "Dados da compra", total e "Revisar compra" com
  revisão antes de gravar. Cupom, frete, data, situação, comprador e pagamento preservados.
- V43 Detalhes: valor e situação em palavras, produtos em lista, coleta vinculada, ação principal antes das demais.
- V44/V45: filtro por tipo; ficha com coletas vinculadas.
- V46 Preços: produto selecionado, histórico completo, evolução, comparação e variações; sem "melhor preço" sem dados.
- Pendente de conferência física no aparelho.

## 24/12 — interação do cartão e componentes compartilhados

- Toque em qualquer área do pedido abre a ficha dele; expandir/recolher é o arraste da esquerda para a direita (também a partir do nome). Toque não expande. Botões, links e diálogos mantêm as próprias ações. Conferido em 390 px: toque, arraste no selo e no nome, arraste curto.
- O botão "Detalhes" do cartão recolhido foi removido (decisão do dono): expandir é o gesto; teclado e leitor de tela mantêm a alternativa fora da tela. Arraste vertical não expande nem abre.
- DS20 teclado do código; DS61 resumo financeiro; DS65 faixa de homologação; V66 Ligeiro; V71 Sincronização.
- DS23: "Cancelar pedido" não existe como operação e não foi criado. DS49: sem ações em lote para pedidos.

### 25/12 — adendos do dono (Home e seletores)

- Atalho "Central de alertas" retirado do painel: o sino é o acesso global. "Ver todas as pendências" aparece só com mais de duas.
- Contadores: pedido do Site já alocado em rota entra em "em ação"; "em rota" conta só rota com saída registrada.
- Filtro de equipe no padrão da referência (título, ícone e descrição por opção, gatilho discreto). Nenhum `<select>` nativo no app; o diálogo cinza pertence a versões anteriores a 23/12.
- Visão individual sem caixas aninhadas; plurais corrigidos; visitas, coletas e serviços explicados.
- Falha de sincronização: notifica só quando se repete, e o histórico guarda um único aviso. A causa da falha vista no aparelho não foi reproduzida (Mais > Diagnóstico registra o motivo).
- Home sem operação: "Operação em dia" (com a hora do último concluído), "Aguardando o primeiro pedido", "Sem movimento hoje", "Atualizando" e "Operação sem confirmação" (falha de atualização nunca vira "em dia"). Consulta histórica e expediente encerrado mantêm o aviso próprio. Caixa repetida de "Nenhuma rota neste dia" só aparece com filtro de motoboy.
- Pedidos concluídos (Home): resumo do valor comercial do filtro (nunca saldo recebido), filtros por origem com contagem, mais recentes primeiro, cinco linhas iniciais, linha inteira abre a ficha.
- Plataforma (25/12): origem, modalidade, quem entrega, quem recebe e pagamento são dimensões separadas. `receipt_authority:'store'` marca entrega pela plataforma com recebimento da loja; ausente significa plataforma (todo o histórico). No iFood a escolha é obrigatória; 99Food e Keeta mantêm plataforma como habitual. Recebimento pela plataforma continua exigindo o contrato financeiro (Epoch1 + liberação no servidor). Correção de recebimento registrado por engano grava `receipt_correction`. Aparelhos com versão anterior leem o pedido marcado como recebimento pela plataforma (não somam o valor à loja) até atualizar.
