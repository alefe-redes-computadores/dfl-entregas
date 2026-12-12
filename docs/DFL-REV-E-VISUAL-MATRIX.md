# Matriz de fidelidade Rev. E — PR #21

Fonte soberana: DFL-ENTREGAS-CADERNO-VISUAL-ORIGINAL-REV-E.pdf (61 páginas), ZIP de capturas originais (58 PNGs verificados contra inventário) e mandato Rev. E. Rev. D é complemento funcional. Páginas 4–61: 48 referências, incluindo variantes. Esta é matriz de trabalho, **não certificação**: 0/48 referências têm comparação visual da implementação com evidência anexada e aceite independente. Os caminhos indicam superfícies a auditar; não implicam equivalência visual, conclusão funcional ou publicação.

| Referência | Página(s) | Estado/cena | Superfície de auditoria | Situação funcional | Evidência visual |
|---|---:|---|---|---|---|
| CI01 | 4 | Central de clientes | app/clientes/page.tsx | parcial: candidatos e vínculo ativo; central visual pendente | Não certificada |
| CI02 | 5 | Revisão de identidade | app/clientes/duplicados/page.tsx | parcial: filtros conservadores; prova e remediação pendentes | Não certificada |
| CI03 | 6 | Detalhes do local | app/clientes/details/page.tsx | pendente: autoridade de local e relações | Não certificada |
| CI04 | 7 | Comunicação do pedido | app/entregas/details/page.tsx | pendente: painel e consentimento | Não certificada |
| CI05 | 8 | Correção de telefone | app/entregas/editar/page.tsx | pendente: proveniência e sincronização | Não certificada |
| ST01 | 9 | Estoque | app/estoque/page.tsx | pendente: comparação visual e workspace | Não certificada |
| ST02 | 10 | Fechamento de estoque | app/estoque/contagem/page.tsx | pendente: fluxo completo | Não certificada |
| ST03 | 11 | Modo mercado | components/stock-supplies/ShoppingSession.tsx | pendente: estados e variantes | Não certificada |
| ST04 | 12 | Fechamento de compra | components/stock-supplies/StockSupplyForm.tsx | pendente: conciliação e comparação | Não certificada |
| OP01/A | 13–14 | Preferências da loja | app/loja/page.tsx | parcial: patch e transição confirmada | Não certificada |
| OP02/A | 15 | Novo pedido parceiro | app/entregas/nova/page.tsx | pendente | Não certificada |
| OP03/A | 16–17 | Novo pedido próprio | app/entregas/nova/page.tsx | pendente | Não certificada |
| OP04/A | 18 | Importação inteligente | app/entregas/nova/page.tsx | pendente | Não certificada |
| OP05/A | 19 | Importação múltipla | app/entregas/nova/page.tsx | pendente | Não certificada |
| OP06/A | 20 | Sequência adaptativa 99Food | app/entregas/nova/page.tsx | parcial: sugestão observada; unicidade servidor/expediente | Não certificada |
| OP07/A | 21 | Endereço inteligente | components/deliveries/AddressAutocomplete.tsx | parcial: preservar componentes do endereço | Não certificada |
| OP08/A | 22 | Prova de localização | components/deliveries/MiniMap.tsx | parcial: validação de coordenadas; origem/prova pendente | Não certificada |
| OP09/A | 23 | Comparação de caminhos | components/home/RouteSequenceAdvisor.tsx | pendente | Não certificada |
| OP10/A | 24 | Sequência | components/home/RouteSequenceAdvisor.tsx | pendente | Não certificada |
| OP11/A | 25–28 | Compartilhar: unificada, dinheiro, compacta, orientada | components/home/RouteAccordion.tsx | parcial: agregação canônica; quatro variantes sem comparação | Não certificada |
| OP12/A | 29 | Mensagem individual | lib/whatsapp.ts | pendente: validação de apresentação e consentimento | Não certificada |
| OP13/A | 30 | Checklist | components/routes/RouteDepartureChecklist.tsx | parcial: itens condicionais e confirmação; evidência visual pendente | Não certificada |
| OP14/A | 31 | Inteligência comercial | components/customers/CustomerRelationshipPanel.tsx | pendente | Não certificada |
| OP15/A | 32 | Experiência do cliente | components/customers/CustomerHistory360Panel.tsx | pendente | Não certificada |
| OP16/A | 33 | Central iFood | components/home/OperationalCommandCenter.tsx | pendente | Não certificada |
| OP17/A | 34 | Confirmação iFood individual | app/entregas/details/page.tsx | pendente | Não certificada |
| OP18/A | 35–36 | Eficiência operacional | components/store/OperationalIntelligencePanel.tsx | pendente | Não certificada |
| OP07/B | 37–38 | Origens e modalidades preliminares | components/deliveries/DeliveryOriginBadge.tsx | pendente: OP08/B prevalece nas cores | Não certificada |
| OP08/B | 39 | Emblemas comerciais definitivos | components/deliveries/DeliveryOriginBadge.tsx | pendente: auditoria de todas as origens | Não certificada |
| OP09/B | 40–41 | Autocomplete de clientes | components/deliveries/CustomerAutocomplete.tsx | parcial: esconder incorporados; variantes e prova pendentes | Não certificada |
| OP10/B | 42 | Reutilizar destino | components/customers/CustomerDestinationSheet.tsx | parcial: vínculo ativo; visual pendente | Não certificada |
| OP11/B | 43 | Seletor de bebidas | components/deliveries/OrderBeverageField.tsx | parcial: seletor de rascunho compartilhado; vínculo persistente com ID de catálogo e prova visual pendentes | Não certificada |
| OP12/B | 44 | Endereço | components/deliveries/AddressAutocomplete.tsx | parcial: componentes preservados | Não certificada |
| OP13/B | 45 | Assistente de localização | components/deliveries/MiniMap.tsx | parcial: coordenadas válidas; precisão/proveniência | Não certificada |
| OP14/B | 46 | Otimizador de rota | lib/route-intelligence.ts | pendente | Não certificada |
| OP15/B | 47 | Compartilhamento | lib/whatsapp.ts | parcial: mesma autoridade de bebidas | Não certificada |
| OP16/B | 48 | Preparar saída | components/routes/RouteDepartureChecklist.tsx | parcial: conferência sem início | Não certificada |
| OP17/B | 49 | Central iFood | components/home/OperationalCommandCenter.tsx | pendente | Não certificada |
| OP18/B | 50 | Inteligência | components/customers/CustomerRelationshipPanel.tsx | pendente | Não certificada |
| OP19/B | 51–53 | Ocorrências positiva, informativa, atenção | components/customers/CustomerReviewPanel.tsx | pendente: três variantes | Não certificada |
| OP20/B | 54 | Diagnóstico | app/mais/diagnostico/page.tsx | pendente: rodapé não aparece na captura | Não certificada |
| RT01/F | 55 | Card da rota | components/home/RouteAccordion.tsx | pendente: comparação integral | Não certificada |
| RT02/F | 56 | Ferramentas | components/home/RouteAccordion.tsx | pendente: consolidação | Não certificada |
| RT03/F | 57 | Checklist interativo | components/routes/RouteDepartureChecklist.tsx | parcial: início condicionado; corrida de associação externa pendente | Não certificada |
| RT04/F | 58 | Rota em andamento | app/rotas/details/page.tsx | parcial: início confirmado; composição visual pendente | Não certificada |
| RT05/F | 59 | Fechamento | components/RouteOperations.tsx | parcial: fechamento da rota separado do expediente | Não certificada |
| EX01 | 60 | Equipe na abertura | components/home/ShiftBriefing.tsx | parcial: seleção/alteração confirmada de equipe no recibo, histórico e revisão concorrente; cotejo e integração com acertos pendentes | Não certificada |
| EX02 | 61 | Acertos pendentes | components/home/OperationalCommandCenter.tsx | parcial: modalidade e fechamento; resíduos/valores/virada de data pendentes | Não certificada |

## Gate terminal

Cada variante deve ter captura real em dados sintéticos, comparação em dimensões equivalentes e registro explícito de divergências intencionais, com estados de foco, teclado, scroll, acessibilidade e erro. Não reutilizar screenshots originais como se fossem capturas do produto. Não publicar por existência de arquivo, teste de DOM ou build isolado. Faltam execução integral, prova de paridade, fechamento de todos os contratos e auditoria independente.

## Rev. F — 13 contratos complementares (61 referências documentais no total)

Caderno contextual: 27 páginas; 21 capturas de protótipo e 4 diagnósticos consultados no PDF. ZIP de capturas independentes indisponível nesta sessão. CTX06-R3 substitui p.11, CTX10-R2 e CTX11–13 prevalecem. Não há 61 telas independentes. Nenhuma das novas referências possui ainda cotejo da implementação certificado.

| Referência | Páginas | Superfície | Estado |
|---|---:|---|---|
| CTX01 | 3–4 | Home | Parcial: projeção relacional, alternância origem/modalidade, resumo de concluídos no histórico e links com recorte; visual pendente |
| CTX02 | 5–6 | Home/motoboys | Parcial: estimativa bruta pela regra vigente sobre paradas confirmadas; saldo, ajustes e histórico financeiro pendentes |
| CTX03 | 6–8 | Pedidos | Parcial: filtros URL, motoboy por ID e competência; visual pendente |
| CTX04 | 8–9 | FilterSheet | Parcial: data e situação no rascunho, prévia do recorte; visual pendente |
| CTX05 | 10 | ClosedRoutesSection | Parcial: contagem e duração comprovada, sem vínculo por nome; visual pendente |
| CTX06-R3 | 19–21 | Minha Loja | Grupos únicos; preservar subfluxos; cotejo pendente |
| CTX07 | 12–13 | Loja/horários | Edição múltipla e exceções; validação pendente |
| CTX08 | 14 | Motoboys | Parcial: atividade por ID, equipe confirmada e política explícita; cotejo e ajustes financeiros pendentes |
| CTX09 | 15 | Equipe | Parcial: contagem de cadastros e equipe confirmada separadas; cotejo pendente |
| CTX10-R2 | 16–17 | Mais | Grupos reorganizados; dados/recuperação e suporte ainda pendentes |
| CTX11 | 18 | BottomNav | Barra flutuante e FAB nas raízes; cotejo pendente |
| CTX12 | 22 | Header/PageHeader | Cabeçalho compartilhado e busca única; cotejo pendente |
| CTX13 | 23 | Loja/Home | Loja e Home com contexto histórico por recibo; estados legados e visual ainda pendentes |

0/61 referências homologadas visualmente com evidência comparativa. Matriz de trabalho, não recibo de publicação.

### Checkpoint complementar — equipe por expediente

Seleção explícita de IDs na abertura/alteração pelo responsável autorizado, validada na transação existente contra pessoas ativas e revisão do expediente; histórico de mudanças no recibo, sem alterar cadastro, criar pagamentos ou inferir presença legada. Limites defensivos (80 IDs por grupo e 80 revisões por expediente) e armazenamento no documento de configurações existente; capacidade/arquivamento de longo prazo e acertos parciais permanecem a validar. Não houve migração ou escrita produtiva. Testes sintéticos adicionados, não certificados.

Origem comercial contextual: Site e origens explícitas reconhecidas; ausência/valor desconhecido permanece não informado. Não se infere WhatsApp de consentimento de envio. Modalidade legada preserva contrato existente; correção global de dados e emblemas fora destas projeções segue pendente. Valores de pedidos concluídos não equivalem a caixa ou lucro.

### Acerto registrado — correção de autoridade de leitura

Recibo existente em texto, imagem resumida e detalhada e ficha usa apenas campos financeiros e ajustes gravados. A conferência atual de rotas e pedidos fica distinta e recolhida; snapshots antigos não congelaram detalhes individuais. Campos ausentes não são preenchidos por regras atuais. Sem nova escrita financeira; registro parcial antecipado, saldo posterior e conciliação continuam dependentes de contrato financeiro transacional, sem duplicar o documento diário.

### Compras e estoque — fronteira de revisão e rascunho

Rascunhos de montagem, checklist, contagem, formulário e modo mercado passam a ser segregados por UID confirmado, com remontagem na troca de conta. Chaves legadas sem proprietário permanecem intactas; não são atribuídas automaticamente. Formulário de edição conserva a revisão observada, inclusive ao restaurar rascunho, e bloqueia gravação obsoleta. Fechamento de mercado envia revisão exibida; mudanças de preços/quantidades invalidam a conferência de linha, preservam o preço digitado e mostram o preço do registro para comparação. Nenhuma confirmação física, despesa ou pagamento criado nesta intervenção. Recuperação assistida de rascunhos legados sem UID e idempotência de criação após perda de ACK/reabertura ainda pendentes. Cotejo ST01–ST04 pendente. Testes adicionados, sem certificação cumulativa ainda.

Complemento: novas tentativas da montagem e do formulário persistem ID e data antes do envio, reutilizando identidade após reinício no mesmo aparelho/conta. Criação simples lê documento e só escreve se ausente; reenvio idêntico confirma por leitura, divergência bloqueia e oferece consulta da compra. Frete estruturado usa mesma transação e não duplica ajuste/despesa ao reconhecer repetição idêntica. A consulta histórica de acerto pode bloquear uma repetição quando o acerto já foi fechado: recuperação assistida permanece pendente. Não se promete unicidade de intenções independentes entre dispositivos/abas, nem recuperação de tentativa após exclusão deliberada do armazenamento. Nenhuma alteração produtiva executada; testes sintéticos e gates ainda pendentes.

Proteção de janela pós-ACK: retirar conteúdo do rascunho antes de aposentar o ID de tentativa; falha de limpeza mantém o ID anterior. Harness real e sintético de frete agora fornece identidade do ator e testa reenvio idêntico, divergente e troca de conta, mantendo negação direta das Rules. Alteração de preço digitado desmarca conferência. Não se certifica nenhum resultado sem novo laboratório.

### Recuperação assistida de compra confirmada

Consulta sob demanda por ID de tentativa e leitura direta do servidor, com conta confirmada. Ausência ou erro mantém identidade e rascunho; compra localizada permite abrir ficha sem encerrar a tentativa, ou confirmar recuperação após conferir estado e valor. Segunda leitura verifica revisão; arquivamento local precede retirada do rascunho e ID. Nenhuma nova compra ou movimento é criado por recuperar. Arquivo de recuperação é local e segregado; restauração/exportação assistida de arquivos antigos permanece residual. Repetição idêntica de frete recebido pode confirmar o documento existente mesmo após fechamento do acerto, sem gerar nova despesa/ajuste; novas coletas continuam bloqueadas pela autoridade histórica. Gate de ator roda antes de leituras e após leituras críticas; fixtures preservam negação de Firestore. Certificação pendente.

### Acertos — conferência explícita e antecipações

Prévia mantém abatimentos excedentes (não truncados a zero), competência do recibo anterior por campo canônico e seleção de rotas por ID. Adiantamento já pago é ajuste de abatimento explícito, sem nova despesa ou transferência. Acerto definitivo exige escolher quitação efetiva ou transporte do saldo e confirmar o snapshot dos valores; fixo em expediente aberto utiliza adiantamentos em vez de encerrar o registro diário. Recibo schema 3 preserva excesso, saldos anteriores, decisão e confirmação do operador. Índice de ajustes manuais no documento do motoboy e consulta remota de pendentes protegem o fechamento contra ajustes novos/cancelados; fretes continuam na autoridade anterior. Reenvio de ajuste idêntico durante a mesma tentativa não cria outro. Resta certificar o fluxo e tratar recuperação de tentativa após reinício, concorrência de clientes legados e encadeamento de saldos entre competências distintas; não se afirma conciliação financeira integral nem pagamento bancário comprovado.

### ST01–ST02 — fechamento físico e estoque

Estoque prioriza críticos, necessidade líquida já descontadas compras comprometidas, compras em andamento e retomada da contagem local por conta; mantém catálogo, radar, histórico, filtros e atalhos. Contagem preserva entrada inválida em vez de converter vazio em zero; progresso individual exige referência atual; divergências mostram quantidade e motivo, revisão explícita e confirmação vinculada ao snapshot. Motivo é gravado no movimento existente, sem classificar consumo/perda/venda automaticamente. Rascunho por UID persiste localmente inclusive após reabertura, sem importar chaves não atribuídas. Não se afirma inventário integral; confirmação sem divergências ainda não possui recibo de sessão persistido no servidor. Cotejo documental realizado; captura da implementação, homologação e gates pendentes.

### ST03–ST04 — revisão de recebimento e integração

Modo mercado prioriza total marcado e progresso, edição contextual de preços e revisão de custos antes de confirmar recebimento. Ficha da compra apresenta revisão física, vínculos e custos antes de integrar, com CAS da revisão observada na transação. Não se altera pagamento, contrato financeiro ou estado de recebimento ao integrar. Preços ausentes e inconsistência financeira legada são explicitados, sem correção automática. Comparação documental ST01–ST04 realizada; captura da implementação, homologação e gates ainda pendentes. As verificações legadas de quitação e envio foram ajustadas às novas proteções sem retirar as suítes.

## Checkpoint de aceleração — competência, localização e evidência de compra

- `5ec7579`, `3ef6342`, `f4bf34e`: competência do expediente real atravessa meia-noite em novas rotas, pedidos locais individuais/em lote, sugestões 99Food, transferência e alocação Site. Criação/associação com recibo observado revalida expediente na transação; preserva identificação e data comercial externa. Home e Loja oferecem retorno ao expediente ativo. Lembretes avulsos abrangem a competência aberta; fixos continuam condicionados ao encerramento confirmado. Não se infere expediente legado nem se altera contrato comercial Site.
- `fc87e21`, `323c969`: links confiáveis distinguem destino explícito de centro de câmera, conflitos de coordenadas não são prova; busca textual preserva endereço. Otimizador considera cursor após urgência e trava, grupos não se sobrepõem, circuito e matriz negam dados inválidos. Não há geocodificação adicional, precisão inventada ou alteração de ordem sem confirmação. Exclusões de ranking/analytics e internos não participam de candidatos automáticos de identidade.
- Artefato Chromium 16453118397, execução 48640105775, SHA abeb3c2, cotejado com PNG original Rev. E: ST03 (`st03-market-390.png`) confirma prioridade da sessão, progresso, total marcado, itens, edição e CTA; captura com todos os itens marcados e 2 produtos não certifica variante original de 4 produtos/2 pendentes. Busca, comparações recolhidas, PDF e detalhes da compra são adicionais legítimos; densidade e CTA continuam divergentes. ST04 (`st04-checkout-390.png`) confirma total, parcelas de custo, conferência física, registro financeiro, confirmação explícita e ação verde. Captura revelou classe CSS exposta no cabeçalho; erro JSX corrigido em 5ec7579, requer nova captura. Ambos cotejos parciais, não homologação. O build/TypeScript daquele SHA falharam apesar de Chromium/emulador aprovados; não se declara candidato verde.
- Laboratório 48643982329: emulador e build estático/Java aprovados, busca inicial reprovada por binding ausente. `6443876` corrigiu bindings e asserções de contratos semânticos; 48644511840 passou busca/TypeScript, PRE-APK apontou duas suítes R66 (assinatura da política e binding do método extraído). Correção usa helper real de expediente e verifica leitura extra, mudança concorrente com zero escritas, preservando as demais verificações. Gate integral do HEAD permanece obrigatório.
- Rev. F continua indisponível para materialização de bytes; 0/61 homologadas integralmente. Não houve merge, alteração de main, publicação, escrita produtiva ou mensagens reais. Permanecem os contratos residuais da matriz, associação concorrente entre escritores externos, homologação física e recibos de versão/assinatura.

### Checkpoint visual CI01 / ST04 — laboratório 48645265375

Artefato 16456643682, SHA e8fad74, Chromium aprovado nas quatro larguras; build isolado e Firestore Emulator aprovados. PRE-APK falhou somente em R79 (literal antigo do retorno antecipado do MiniMap). R79 passa a verificar a ordem real do hook e do guard no AST, mantendo a proibição de mapa sem destino válido.

- ST04, `st04-checkout-390.png`: comparação direta com original 1002737025.png confirmou título limpo após correção JSX, total destacado, custos, conferência física, registro financeiro, confirmação explícita e integração. A variante sintética tem dois itens, não quatro; o novo texto distingue integração de pagamento. Comparação parcial registrada; não é homologação integral.
- CI01, `gold-consistency-390--clientes.png`: comparação com original 1002737009.png revelou busca abaixo de inteligência/ranking, ausência de alternância de destinos e revisões e indicadores sem a hierarquia aprovada. Intervenção em e76540a prioriza busca, contadores reais, Clientes/Locais/Revisões e lista compacta; ranking/inteligência seguem acessíveis. Locais são destinos de cadastros por par cliente/endereço, não um cadastro de imóveis nem dedução de identidade compartilhada. Grupos detectados não equivalem a revisões pendentes confirmadas no servidor. Ficha abre destino por ID, sem abrir mapa de cidade fictício; contexto de lista por UID. Teste Chromium dedicado de homônimos, destino compartilhado, alias incorporado, retorno à lista e ausência de overflow. A nova captura ainda precisa ser obtida e cotejada.
- Cadastro individual e lote com destino de rota real conferem existência e estado aberto dentro da transação, inclusive registros sem ID comercial; proteção adicional da conta antes da escrita. Não resolve sozinho a janela de associação por escritores externos nem a corrida em que a composição muda entre consulta e transação de saída/fechamento. Sem mudança unilateral de contrato Site ou migração produtiva.

Estado terminal: 61 referências mapeadas, cotejos parciais documentados, zero homologações integrais. Main e publicação permanecem protegidas.

- CI01 — comparação do original Rev E com `ff7c680`, laboratório 48648288311 (320px): busca, totais, Clientes/Locais/Revisões e destinos independentes aparecem. Nome e cabeçalho truncados e indicador de grupo cortado; intervenção posterior usa ação compacta acessível e texto integral no cartão. Nova captura obrigatória; não homologado.

### Rev. E — inspeção operacional Rota 0 e CI05

- Artefato Chromium 16461532911 do run 48657330969, SHA 2f642841, conferido com as referências adicionais de coleta: abas pendentes/recebidas, taxa, fornecedor/motoboy, ações separadas e conferência física. Ressalva identificada e corrigida na próxima candidata: coleta sem itens e sem valor de produtos não oferece lançamento de estoque. Não equivale à aprovação integral das 61 referências.
- CI05: correção isolada no painel de comunicação; destinatário do pedido e contato do cadastro distintos, escopo explícito com confirmação de vínculo, consentimento novo não herdado, atualização com revisão e preservação dos contatos anteriores. Site mantém autoridade e confirmação pelo espelho. Não executa envio nem modifica situação financeira ou rota. Edição geral não altera automaticamente cadastro vinculado. Evidência de produção e comparação visual ainda pendentes.
- CI03: corrigido bootstrap do teste Firestore para Node com global crypto somente leitura; cenário integral deve executar novamente, sem transformar falha em aprovação.

### RT01-R3 — adendo soberano de densidade

Original 1002737976 inspecionado pelo III-R3. Cabeçalho, atalhos agrupados e margem relacional implementados no código com preservação de ações e identidade por fonte real. Laboratório deve gerar `rt01-r3-*` nas quatro larguras e verificar a navegação/ações existentes. Sem certificação visual até comparação das capturas reais; WhatsApp específico permanece dependente de origem comercial estruturada, nunca inferida de consentimento.

- RT01-R3: artefato Chromium 16468570400 (run 48670483844, HEAD 3c2face) recuperado. Cotejo de rt01-r3-390.png constatou margem Loja verde, três atalhos e valor, porém título truncado e dois CTAs duplicados de checklist, além de acesso de ficha fora das ferramentas. Correção candidata posterior preserva preparação sem despacho, revogação, saída, alertas e acesso à ficha; exige nova captura nos quatro viewports. Não certificada.

### III-R3 — CTX02, CTX06-R3 e CTX10–13
Rev. F p.5–6 e 16–23 lidas com as imagens originais via leitura autorizada do PDF; ZIP bruto ainda indisponível. Cotejo com artefato 16468570400 (HEAD 3c2face), 390px: Minha Loja tem agrupamentos operacionais e de gestão, com configuração ainda mais expandida que referência; Mais preserva conta, aparência, integridade e segurança, mas dados/recuperação e suporte não estão presentes. Cabeçalho possui sino único com contador único, busca e sincronização adicional existente; navegação flutuante presente. Toast de detalhe do lote real abre gaveta legível em 390px, sem classe CSS aparente; outros estados/larguras não certificados. CTX02: resumo em três métricas prioriza líquido registrado ou bruto estimado identificado; estado de recibo por ID canônico e competência, conflito explícito, adiantamentos e ajustes por fonte, saldo original transportado sem presumir conciliação posterior. Atalhos únicos; valor comercial transportado secundário. Sem leitura remota nova, escrita financeira ou mudança de regra. Testes sintéticos de autoridade e captura CTX02 adicionados. Rev. F continua parcialmente cotejada; não homologada.

- Laboratório 48678232206 (a9cb6ca): 3/4 gates aprovados, Chromium 320px integral e 360px interrompido no retorno de CI03 (busca ainda vazia). Artefato 16470996865 contém 135 arquivos, não certifica conjunto de quatro larguras. Correção candidata protege render de Clientes até restaurar sessão por UID, teste preserva igualdade da busca e acrescenta alias/aba. Nenhuma referência visual promovida a homologada.

### III-R3 — cotejo visual dirigido CI03, OP06/A e OP11/B
Artefato 16470996865 (a9cb6ca), 360px: CI03 confirma ficha, referência compartilhada, clientes homônimos separados por unidade, contagem por vínculo e ações reais; espaçamento vertical dobrado diverge do original. OP11/B confirma quantidades, vínculo explícito de catálogo e descrição manual, porém faltam prévia de resumo, divulgação progressiva do texto e cor azul do CTA. OP06/A confirma uso manual da sugestão 99Food no teste, mas a captura após aplicar não comprova histórico/base visíveis. Candidata compacta CI03 sem ocultar vínculos; OP11/B ganha prévia real e edição manual recolhida; OP06/A mostra último número observado, histórico curto e próximo código, usando o mesmo motor sem automatizar cadastro. Nova captura antes e após aplicar. Cotejos parciais; sem homologação integral.

- ENT-F01 / ONE TOAST: correção solicitada pelo proprietário para que Detalhes não duplique a altura. Referências VAULT e Finance verificadas por código fonte (inline + drawer). Novo candidato com envelope uniforme 60px, largura responsiva, ação e X alinhados, sem segunda linha. Teste Chromium compara geometria após entrada e abre a gaveta com conteúdo original. Não homologado; resultado anterior 48691782795 falhou em geometria e duração terminal.

- ONE TOAST: run 48692852362 constatou falha de alvo acessível Detalhes; mantido requisito mínimo 44px nas duas dimensões, candidato reserva 46px verticalmente. Igualdade de envelope e alinhamento passaram até essa asserção na primeira largura; não certifica as quatro.

- Checkpoint técnico 98886c8 aprovado 4/4 (48780485881); não equivale à homologação visual integral. Rota 0 transversal acrescenta três capturas reais esperadas por largura (perfil, ficha, acerto), com coleta isolada de fixo; preserva estado do recibo histórico. Novo HEAD requer recertificação.

- Artefato 16522367992 do HEAD 9ca37a6 (48782679612): 305 arquivos, Chromium PASS em quatro larguras, incluindo DFL_QUOTA_CROSS_SURFACE_PASS e DFL_ONE_SHEET_FEEDBACK_BROWSER_PASS. Inspeção direta de gold-quota-profile/collection/settlement-390 e gold-feedback-short/action-390: coleta isolada fixa computada na diária de R$100 sem acréscimo, ficha e histórico vinculados, Detalhes e X inline sem ampliar envelope. Divergências observadas de título truncado, rótulo de dias e nominal da compra corrigidas na candidata. TypeScript/build ainda falharam nesse SHA; não constitui homologação integral.

### Cotejo de oito referências — evidência 16522367992 (9ca37a6, 390px)
Comparação direta com recortes do inventário original Rev. E. Resultado parcial, não homologação:
- CI01: estrutura pesquisa/métricas/abas e ações presente; captura é aba Locais, original Clientes. Contagem Destinos não equivale a Locais; falta comparação da aba Clientes e revisão.
- CI03: cabeçalho de local, localização, três indicadores, referência de acesso e clientes por unidade presentes; ações de vínculo e alias adicionais, cards mais densos. Mantida distinção cliente/unidade; não equivalência de todos os estados.
- OP06/A: base observada, próximo código e uso explícito presentes no formulário. Histórico recolhível em vez de painel independente; imagem da tela inteira dificulta inspeção de densidade, não aprovada como equivalência.
- OP11/B: seleção por quantidade, inclusão manual, prévia e CTA azul presentes; busca de catálogo e vínculo explícito adicionais. Bottom sheet em vez de página; ausência de captura de variantes manuais e múltiplas.
- ST01: indicadores, conferência e reposição presentes; busca, atalhos e planejamento adicionais. Comparação parcial; cenário de conferência em andamento não comprovado nessa captura.
- ST03: progresso, total, itens, edição e revisão presentes; tela mantém ficha da compra abaixo da sessão, diferente do workspace isolado do original. Requer avaliação da densidade.
- ST04: total e composição, conferência física, registro financeiro e CTA verde presentes; confirmação explícita e sheet são diferenças intencionais de proteção. Captura com valores sintéticos sem frete/outros; divergências e teclado ainda não cotejados.
- OP14/A: métricas e pontuação comercial presentes em diretório, não no perfil individual ilustrado. Não considerar equivalência com a ficha de relacionamento; evidência correspondente ainda necessária.
Nenhuma promoção para homologado. O Chromium PASS deste artefato não substitui a prova de fidelidade de cada estado; o HEAD b1807df posterior falhou por sintaxe e exige novo laboratório.

### III-R4 — auditoria residual A08, A12 e A13

O gráfico compacto de participação excluía WhatsApp apesar do modelo reconhecer o canal; a projeção agora inclui WhatsApp e origem não registrada, sem alterar origem externa, registros, valores ou consentimentos. Teste de conservação das contagens e da ligação entre modelo e gráfico. A12: o procedimento R203 de GET autenticado continua sendo a autoridade; regra de produção não verificada nesta sessão. A13: matriz preservada, sem promoção de cotejo parcial para homologação. Novo laboratório integral obrigatório no HEAD resultante. HOLD MERGE / HOLD PUBLICAÇÃO.

## IV-R3 — auditoria reversa de cobertura, 12/12/2026 (aberta)

HEAD auditado 7623bc35a659238b1e36e084ebfd6cbf0481baa6, run 48966856913: Emulator, Chromium, build SUCCESS; PRE-APK falhou R299 P8 e R286 por asserções da antiga truncagem de 72 linhas. Preservado limite por página com verificação comportamental de 145 linhas, conservação integral e limite de pixels. Não equivale a gate final.

Autoridade reaberta nesta rodada: mandatos Rev. E/F na Biblioteca, PDF E pp.40–42 (originais OP09/B e OP10/B), PDF F pp.3–6 (CTX01–03), matriz terminal III-R4 e três documentos versionados. ZIP E materializado e verificado: 58 PNGs, CRC íntegro, SHA-256 b5f93dd535d01f67c9f33ae50d7e3c0e1b4f971c075351f36dbe7cfb7747df63. ZIP F ainda não recuperado. Não se declara inspeção visual integral dos demais originais nesta rodada.

| Contrato | Requisito / superfície real | Omissão ou evidência | Classificação / prioridade |
|---|---|---|---|
| OP09/B | Busca contextual no formulário Nova/Editar; CustomerAutocomplete | Histórico, origens, telefone, endereço e homônimos testados em Chromium; escolha de unidade descartava address_id; teste anterior parava antes do clique. Correção encaminha endereço bruto confirmado e IDs ao sheet. | PARCIALMENTE IMPLEMENTADO · P1 |
| OP10/B / CI03 | Confirmar destino por ID e unidade; CustomerDestinationSheet, Nova/Editar, customer-places-store | Preseleção por ID bruto, revalidação do endereço e mensagem da unidade; Chromium ampliado até confirmar no formulário. Vínculo histórico PlaceOrderLink ainda depende da ação própria linkOrder; não demonstrado commit do vínculo automático na criação/edição nem recuperação por rascunho. | PARCIALMENTE IMPLEMENTADO · P1 |
| Acertos / adendo | Imagens completas, compartilhamento real | Chromium anterior aprovou PNG, não envio Android; regressões de limite P8/R286 corrigidas com comportamento, não truncagem. | AGUARDANDO HOMOLOGAÇÃO FÍSICA (share) / P1; redesign integral ainda parcial |
| A12 / P0 | Rules produtivas e coexistência | R203 readback owner-only confirmado; regras candidatas e 53 casos sintéticos anteriores. Emissão/refresh real, caches/filas, consumidores privilegiados e ativação continuam sem prova. | PARCIALMENTE IMPLEMENTADO · P0 |
| CTX01–03 | Home histórica, resumo por motoboy, pedidos relacionais | Originais F pp.3–6 recuperados; cotejos históricos preservados, não promovidos a certificação atual. | IMPLEMENTADO COM RESSALVA · P1 (projeções); variantes completas pendentes |

Demais referências e A01–A13 mantêm status e ressalvas das linhas anteriores; não presumir que ausência de nova falha implique cobertura. 61 referências indexadas, zero homologações integrais formalizadas. A próxima auditoria deve verificar a gravação transacional de destino/unidade e retorno histórico, sem inferir vínculo por texto. HOLD RELEASE.

- OP09/B — segunda omissão comprovada: o antigo `.slice(0, 6)` descartava os demais candidatos e informava apenas seis resultados, contrariando o mandato de ampliar consulta e expondo risco de cadastro duplicado. A candidata mantém ordenação e proteção de identidade, informa o total real e oferece expansão progressiva local; novo cenário Chromium com nove clientes verifica acesso aos três antes ocultos. Não altera banco nem mescla cadastros. Classificação: implementado com ressalva, gate novo pendente; não certifica persistência de PlaceOrderLink.

- OP10/B — lote relacional: confirmação do destino leva snapshot local de IDs ao rascunho e tentativa de pedido; criação individual/lote e edição explícita usam a transação de entrega para gravar o `customer_place_orders` existente, com leitura do vínculo, cliente ativo, unidade, identidade e histórico. Recuperação verifica também a relação persistida, não apenas ACK do pedido. Ficha mostra a unidade se o endereço corresponde ao snapshot. Correção de vínculo histórico divergente permanece deliberadamente bloqueada; Site não recebe escrita unilateral. Testes de tentativa, emulador de criação e Chromium adicionados, ainda sem certificação. Classificação: PARCIALMENTE IMPLEMENTADO até gates e verificação de edição/retorno completo.

- Salvaguardas do lote relacional: escolha de unidade fica explicitamente selecionada (não confirmada) antes do ACK; seleção de outro endereço não conserva unidade anterior. Cadastro manual não enriquece o cliente antes da validação atômica de destino escolhido. Origem iFood mantém o fluxo estrito e Site não recebe seleção local. Limite de 500 escritas por lote, autorização do proprietário e teste de rascunho, órfão de relação e preseleção ambígua adicionados. R80/R77/R84 preservam os requisitos de ausência de escolha automática e render limitado, com semântica da seleção explícita. Certificação ainda pendente.

- OP10/B — evidência 48971867896 em HEAD 23e310f: Firestore Emulator SUCCESS, logs `GOLD OP10B EDIT` (CAS real, unidade, troca de conta, vínculo obsoleto, recibo histórico preservado) e `GUARDIAN_IV_CREATION_EMULATOR`; build isolado SUCCESS. A homologação visual e os demais gates continuam independentes.
- Adendo sequência de rota — reserva transacional por motoboy ID e competência, consulta das rotas canônicas atuais, nomes manuais preservados e sugestão concorrente rejeitada com nova proposta. Reserva é monotônica durante a competência. Escritores legados e alterações manuais ainda podem criar rótulos iguais deliberadamente; não equivale a garantia global durante coexistência. Novo teste real de concorrência no Emulator, ainda não certificado. P0 financeiro inalterado.

## IV-R3 — marco de congelamento de escopo, 12/12/2026

Run 48972937726, HEAD 69a872e: quatro jobs SUCCESS; Auth SDK real em projeto demo, emissão/refresh e isolamento de claims, OP10/B edição/CAS e histórico, concorrência de sequência e criação confirmada. Chromium em 320/360/390/430px: relacionamento de cliente, retorno, estoque, formulário e rascunho; logs de exportação confirmam 35 pedidos em uma imagem resumida e três detalhadas nas larguras 360/390/430. Vercel previews SUCCESS para Entregas e Tracking. Promover apenas esses cenários funcionais a certificados nesse SHA, não o conjunto das 61 referências nem o compartilhamento nativo. Em 71d40d6, build e Emulator SUCCESS; PRE-APK R40 falhou pela ausência de process no VM isolado. Adicionada configuração explícita de build legado e asserção de namespace, preservadas as comparações originais. Novo HEAD requer gates. Congelamento: nenhuma nova experiência, arquitetura ou refinamento especulativo. Corrigir apenas omissão material de contrato aprovado ou falha reproduzida. Não confundir o congelamento com conclusão da auditoria.
