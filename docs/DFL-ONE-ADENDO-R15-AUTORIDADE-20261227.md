# Adendo R15 "Absolute Authority & Retry Closure": parecer do Muse sobre 2ab7438 (E01–E08)

Cumulativo, PR #33. O relatório do Muse não veio anexado: a base são os achados descritos no mandato do
proprietário (27/12/2026). Dados reproduzidos aqui são sintéticos. Envio real, APK, merge e produção em HOLD.

## Estado por determinação

| Item | Antes | Causa | Depois | Certificação |
|---|---|---|---|---|
| E01 indicadores | Início, Ligeiro e Relatórios contavam universos diferentes sem dizer | pendentes do Início incluíam retirados da operação; o Ligeiro somava "a receber" por outra regra; rotas "abertas" sem escopo | Início lê `dayOrderIndicators` e diz quem foi retirado e quem fica fora dos Relatórios; Ligeiro usa a regra da conferência da rota e diz que conta rotas de todos os dias | automática (`test-r15-indicators-search`): Início e Relatórios usam a mesma regra de quem conta, e o Relatório diz o que soma e o que deixa de fora; falta ver na homologação |
| E02 dinheiro | "Valor total dos pedidos" R$ 152 ao lado de parcelas somando R$ 162 | o total não incluía a taxa de nova entrega, que "A receber" incluía; quem voltou à loja virava "sem cobrança"; taxa já recebida sumia | pedidos + taxas = a receber + na plataforma + recebido + depois; taxa e "total com taxa" à vista; ficha casa o recebimento pela tentativa; cartão compartilhado não cobra quem voltou à loja | automática (`test-r15-retry-money`, 8 cenários); falta laboratório hospedado |
| E03 identidade | "2ª tentativa" só no cartão da entrega | cada tela montava o próprio texto | `retryAttemptLabel` na ficha, na parada da conferência, no resumo de dinheiro, no histórico e no cartão | automática; conferência visual no laboratório |
| E04 link | "Failed to fetch" | o app chamava o próprio servidor sem cookie; a proteção da HML web desvia para o login da Vercel (302) e o navegador recusa | cookie da mesma origem só na HML web (`clientCredentials`); produção e nativo seguem sem cookie; falha de rede em português | automática (`test-r15-hml-fetch`); falta ensaio hospedado com login |
| E05 busca | a busca do Ligeiro não achava a Fanta e o termo seguia para outra aba | só filtrava avisos, clientes e bairros; o texto não era limpo | usa a busca completa do app (produtos ativos, clientes, pedidos) e limpa ao trocar de aba ou área; privacidade respeitada | automática (`test-r15-indicators-search`) |
| E06 previsão | "indisponível" com sessão autenticada | na HML a rota só aceita a conta do dono de produção, que não existe no Firebase de homologação: recusa toda sessão. A variável da chave existe (conferido pelo nome) | a tela diz que o acesso não está liberado; o servidor registra só o código do erro | liberado pelo proprietário em 27/12: conta de teste lê só na homologação (ver abaixo); automática (`test-one-weather`); falta ver a previsão real publicada |
| E07 bilateral | — | — | executor do Site rodou os laboratórios dele contra `6de780a2` (Postgres local, provedor simulado, sem requisição externa): aprovados. HML do Site em `7cbecbda` | pendente: nenhum evento real HML × HML; exige login da conta de teste. `DFL_DELIVERY_FAILED_EMIT=1` criada só no projeto HML em 27/12, com autorização do proprietário; o diagnóstico publicado confirmou que a conta de serviço é do Firebase de homologação; vale na próxima publicação |
| E08 falso verde | suítes verdes com os defeitos presentes | testavam cada número e cada função isolados, ou a presença de texto; nenhuma exigia que total e parcelas fechassem com taxa, buscava produto pela tela do Ligeiro, trocava de aba ou chamava o servidor atrás da proteção da HML | três suítes novas de comportamento | feito para E02, E04, E05 e parte de E01/E03 |

## Testes atualizados
Oito suítes exigiam o texto fixo `credentials:'omit'`; passam a exigir a regra compartilhada, cuja garantia
"sem cookie em produção" é provada em `test-r15-hml-fetch`. `verify-v111-r68-premium-ux` passa a exigir a
contagem compartilhada de pendentes. Nenhuma proteção removida.

## Gates do código `d53a6ac2`
- `pre-apk`: 512 suítes; `tsc` e `git diff --check` limpos.
- CI: navegador (chromium), busca e regressões, emulador Firestore, montagem isolada e trava HML aprovados.
- Laboratório local: parte principal aprovada em 320/360/390/412 px; parou depois por falta de memória do
  servidor de desenvolvimento desta máquina. Não conta como aprovação local completa.
- Sem captura renderizada das linhas novas com taxa de nova entrega (os dados do laboratório não têm
  retentativa): conferência visual pendente na homologação.

## E09 e E10/OM01–OM07 — importação e mensagens ao motoboy (adendo cumulativo)

| Item | Antes | Causa | Depois | Certificação |
|---|---|---|---|---|
| E09 valor junto da forma | "2,00 (Dinheiro)" com cupom ficava sem valor a cobrar | o interpretador só aceitava o valor direto quando vinha com "R$" | reconhecido com ou sem "R$" (com centavos) em iFood, Keeta e 99Food; total e cupom separados; duas formas ou inteiro solto vão para conferência | `test-r15-tender-import` |
| E10 links | portal iFood colado no link do mapa, sem identificação | o compositor juntava os endereços sem rótulo | "Abrir localização", "Confirmar entrega iFood", "Abrir roteiro/trecho"; avisos de localização incerta preservados | `test-r15-courier-message` |
| OM03 autoridade monetária | total da parada sem a taxa de nova entrega; "Receber depois" virava cobrança | soma própria do compositor | `directDueCents` (a mesma das rotas); "Receber depois · não cobrar" | `test-r15-courier-message` |
| OM01/OM04 hierarquia | rua e bairro na mesma linha; numeração em emoji | — | "ENTREGA 01 · plataforma", endereço e bairro em linhas, cobrança em destaque, 2ª tentativa visível | `test-r15-courier-message` |

Limites: botões interativos não foram usados (o compartilhamento é texto comum do WhatsApp); o BOT não envia mensagem ao motoboy por este repositório; nenhum envio real foi feito. Testes que fixavam a redação antiga ("Pedir código", "· Dinheiro") foram atualizados mantendo as garantias.

## Previsão na homologação (autorização do proprietário, 27/12/2026)

- A conta de teste autorizada passa a ler `/api/weather` **só na homologação**: sessão válida, lista de teste, sem revogação e gate HML (`hmlAccess`). Produção continua restrita à conta do proprietário; sem sessão não há acesso. Chave no servidor, cache compartilhado e teto mensal inalterados. Esta é a segunda exceção registrada ao contrato "conta de teste não ganha privilégio de servidor".
- Automática: `test-one-weather` (autorizada lê; sem sessão, fora da lista, revogada, credencial produtiva e produção recusam). Laboratório de navegador: cartão no Início com leitura sintética (320–430 px).
- Falta: ver a previsão real no Início da homologação publicada, com a conta de teste.

## Ligeiro × Relatórios (E01, complemento)

A contagem por canal do Ligeiro ("iFood caiu?") abre o Relatório, mas ainda contava teste do proprietário e cadastro interno. Passou a usar `countsInReports`, a mesma regra (`test-r15-indicators-search`).

## E11 e E12 (adendo "Intelligent Inbox & Route Experience", 27/12/2026)

| item | feito | estado |
|---|---|---|
| E11 Caixa contextual | sem link ou escolha do operador, abre em Site se houver pedido pendente, senão em Importar, só depois de sincronizar (sem rede, após espera curta); escolha e importação não são trocadas; Site azul, Importar verde-petróleo, inativa neutra, contadores reais; aviso repetido do topo removido | automática (`test-r15-inbox-routes`); falta ver as capturas e a homologação |
| E12 escolha de rota | uma lista (`RouteChoiceList`) no cadastro, na edição, no pedido do Site e no envio em lote: rota, motoboy, estado, bairros dos endereços já vinculados (sem bairro, não aparece), quantidade, pedido em vinculação, "Vincular à Rota X", nova rota. Elegibilidade, preflight e concorrência inalterados | automática; capturas com nenhuma, uma e várias rotas no laboratório |

### Certificação de laboratório (685b3e29, 28/12/2026 UTC)

CI verde, incluindo o laboratório de navegador. Capturas conferidas: escolha de rota com nenhuma, uma e várias rotas (pedido em vinculação visível); Caixa em Site (azul) e Importar (verde-petróleo).

Sem captura: Caixa com rascunhos salvos (lista antes da importação) e cartão do pedido com bairro, número e valor preenchidos. Diferença conhecida do desenho E11: os rascunhos mantêm o cartão atual, com as ações, sem o ícone colorido por plataforma. Previsão do tempo real, link de acompanhamento (E04) e D01–D05 dependem de acesso à homologação.

## Caixa de Entrada GOLD (CI-R15-01..07, 28/12/2026)

Decisão expressa do proprietário: cada plataforma usa a cor semântica que já tem no app (a cor da Keeta nos desenhos é ilustrativa) e os cartões podem ficar menores.

| Item | Implementação | Comprovação |
|---|---|---|
| CI-R15-01 | A escolha automática da aba vale na entrada; a volta de um lançamento restaura o contexto. | laboratório `inbox-lot` |
| CI-R15-02/04 | Cartão compacto com selo e filete na cor do canal (`originAccent`), detalhe em "Revisar". | capturas `inbox-lot-*` |
| CI-R15-03 | Mesma lista relacional de rotas (`RouteChoiceList`) na conferência do lote. | `inbox-batch-sheet-*` |
| CI-R15-05 | Seleção, "Selecionar todos", total, conferência, rota comum ou por pedido, lançamento do conjunto. | `test-r15-inbox-batch`, laboratório |
| CI-R15-06 | Aba, filtro, busca, seleção e rolagem preservados. | laboratório (ida e volta) |
| CI-R15-07 | Um pedido por vez, com o recibo durável do cadastro individual; só sai da Caixa após a confirmação; falhas listadas; nunca "sucesso" com falha; tentativa sem confirmação bloqueia repetição. | `test-r15-inbox-batch` (contrato); gravação real e falha parcial aguardam HML |

Interpretação do executor (conservadora): fica no individual o pedido que ainda exige uma escolha (forma de pagamento não informada, valor, telefone ou número a conferir, endereço ausente, iFood entregue pela plataforma, pedido no nome do proprietário). O lote não envia mensagem ao cliente.

## CI-R15-08: importação contextual (28/12/2026)

Causa: as pendências eram calculadas só sobre o texto colado; importar um complemento podia apagar cupom e taxa
digitados e desmarcar pagamento vindo de importação anterior; a edição recusava tudo ao primeiro nome diferente e
trocava valor e pagamento sem avisar.

| Entrada | Como consolida | Estado |
| --- | --- | --- |
| Nova entrega (iFood, 99Food, Keeta), com pedidos adicionais | `consolidateImport`; prévia com "Aplicar …" quando já há dados | implementado, aguardando homologação |
| Edição de entrega | `consolidateImport`; o pedido salvo é informação confirmada | implementado, aguardando homologação |
| Caixa de Entrada (todas as origens, inclusive Site copiado, WhatsApp e loja) | `enrichInboxDrafts` pelo número do pedido ou ID | implementado, aguardando homologação |
| Rascunho da Caixa aberto no cadastro | formulário vazio recebe tudo; complementos seguintes consolidam | implementado, aguardando homologação |

Interpretação do executor:
- Na Caixa, texto sem número de pedido nem ID (só um endereço) não tem a qual rascunho se juntar com segurança e
  vira um item próprio, como antes. Para completar um pedido específico, abra-o e importe no formulário.
- O cadastro manual "Loja" não tem caixa de importação; não foi criada uma.
- Bebidas e observações se somam; não geram divergência.
Atualização 28/12 (R16-E07): o laboratório passa a certificar a aba de abertura e a escolha manual; rascunhos salvos, ícone por plataforma, bairro, número e valor aparecem na captura do lote.
