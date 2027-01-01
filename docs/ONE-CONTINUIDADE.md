# ONE — continuidade e índice de autoridade (DFL Entregas e Ligeiro)

Ponto de entrada para quem assume o repositório. Regras ficam em `AGENTS.md`; aqui, só onde estamos e onde procurar. Conferir o estado real com `git log` e a PR antes de agir: este arquivo pode estar atrasado.

## Índice
| Assunto | Onde |
|---|---|
| Governança, autoridade, testes, proteções | `AGENTS.md` |
| Design e critérios de aceitação | `docs/ONE-PREMIUM-DESIGN-DNA.md` |
| Contratos de experiência para testes | `scripts/lib/design-contracts.cjs` |
| Inteligência operacional e convergência GPT | `docs/DFL-INTELIGENCIA-OPERACIONAL-MAPA-20261221.md` |
| Convergência GPT (matriz por capacidade) | `docs/ONE-CONVERGENCIA-GPT-20261222.md` |
| Homologação (HML) | `docs/DFL-HML-*.md` |
| Retentativas de entrega (preparação) | `docs/ONE-RETENTATIVAS-PREPARACAO-20261223.md` |
| Suíte local antes do APK | `node scripts/pre-apk.cjs` (não roda `tsc`; rodar à parte) |
| Laboratório de navegador | `scripts/test-r85-browser-lab.cjs` (variáveis no próprio arquivo; CI `chromium`) |

## Estado em 30/12/2026 — R19 congelada para certificação bilateral (Guardian "Release Freeze")
- **Candidata Entregas (não substituir):** `810295f88207b790cfd238cebe30deb2b3c38965`, publicada na HML web (`/api/system/release` conferido 09:44 UTC). Checks verdes.
- **APK B771:** execução `52665451852` sobre o mesmo SHA; `com.dfl.entregas`, versionCode 771; sha256 `6223689adf698b2679f3d766258129e43aa182fedc34c621e0c38bb480e5bba4`; certificado SHA-256 `23ec9c8d…30cfb`, igual ao do B768.
- **Destino do APK:** servidor e Firebase de **produção**. Certificação bilateral com o Site HML é pela **web HML do Entregas**, não pelo APK.
- **Link privado:** Pedido → Histórico e acompanhamento → Emitir link privado.
- **Site publicado pelo outro executor:** `62140699d82c`. Laboratório local parcial com este par (só nova tentativa sem taxa): link do visitante atualiza sozinho (pedido e confirmação). **Divergência no Site:** em "Meus pedidos", depois da nova tentativa confirmada e reinserida, o cartão ainda diz "Peça uma nova tentativa abaixo" junto de "Nova tentativa confirmada" (até nova saída). Dado: `redelivery.status=confirmed` com `deliveryTrackingEvent=delivery.failed`; regra em `src/lib/deliveryTracking.ts` do Site. Não corrigido aqui.
- **10:09 UTC — substitui o Site acima:** a HML do Site passou a `d978c336fbfc` (`/api/health` conferido), com correção do cartão de "Meus pedidos" informada pelo executor do Site; não reexercitada aqui. Contrato entre os apps sem mudança. Par vigente para o Muse: Entregas `810295f88207` × Site `d978c336fbfc`.
- **Não repetido neste par:** taxa, encerramento com link aberto, Pix, D01–D05 completos. Aguardam o Muse.
- Sem merge e sem produção até autorização do dono. Nova intervenção só com falha concreta.

## Estado em 29/12/2026 — R18: identidade de clientes e qualidade contínua (ramo, não publicado)
- Feito no ramo: unificação guiada (V02/V03), Início com loja fechada (V01), relatórios em PDF e mensagem do acerto, gate `scripts/test-one-quality-gates.cjs`.
- Pendentes: aprovação visual de V04–V07; desempenho de abertura (A02); auditoria visual das demais telas (`sem-certificacao-visual` em `scripts/lib/quality-coverage.json`); contexto relacional nas outras entidades; demais mensagens; D01–D05 hospedado; parecer de diff mínimo para produção; APK novo.
- Publicar na HML depende de autorização e de não haver homologação em andamento. Sem produção.

## Estado em 28/12/2026, 11:30 UTC — candidata R16 na HML
- Entregas `d1b297bb` (`dpl_8mzZNbPtwLVnnWTiaHr7X8Ef67po`); Site `1500aded6564`. Estado por item: `docs/DFL-ONE-R16-ENTREGAS-20261228.md`.
- Falta com pessoa logada: gerar e abrir link, ensaio D05, D01–D05 entre os ambientes, capturas do Muse.
- Para voltar a desligar os links na HML: `DFL_TRACKING_GATE1_ACTIVE` e `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED` = 0 e publicar.

## Estado anterior em 28/12/2026 — candidata na HML, certificação bilateral pendente
- Publicados e conferidos (10:19 UTC): Entregas `9aa9b09d1f2eff534e1f1a3273260686c5ff8f31` (`dpl_2JoXsYFrfTpQWrkJ9oXZyfrqw19e`); Site `2f0f275ab0bdff99cfcc48b5b62e7fc6997ddbea` (`dpl_G9uN5pWWMBnVrxDCi1KAyyhyGwEA`). Commits posteriores no ramo não estão na HML.
- Roteiro humano: `docs/DFL-HML-ROTEIRO-ENTREGAS-20261228.md`. D05 desligado; produção, BOT e mensagens reais inalterados. Não republicar sem necessidade.

## Estado em 27/12/2026 — R15 compras, retentativas e realocação (enviado à HML)
- Conteúdo do app: `fe5cad60` (CI completo verde em `a9dd71a7`, inclusive `chromium`; suíte local 509 sem erro). Este envio acrescenta só evidência e uma espera maior no laboratório. Conferir a identidade em `/api/system/release`.
- Evidências: `docs/DFL-ONE-ADENDO-R15-RETENTATIVAS-20261227.md` e `docs/DFL-ONE-ADENDO-R15-COMPRAS-CONFERENCIA-20261227.md`.
- Falta: aparelho e Muse; previsão do tempo real com conta logada; ensaio hospedado HML × HML; robô desligado. Sem APK novo, merge ou produção.

## Estado em 27/12/2026 — candidata cumulativa enviada à HML
- Código certificado: `07d02703` (CI completo verde; suíte local 506 sem erro). Este envio acrescenta só documentação. Conferir a identidade em `/api/system/release`. Autorização: o proprietário pediu a publicação ao terminar (27/12).
- Falta conferir na HML publicada: previsão do tempo real (cache, franquia, indisponibilidade, chave só no servidor, Ligeiro); composição por lanche Site × Entregas de ponta a ponta; visual das telas que o laboratório não exercita (previsão, compras pendentes, endereço, ritmo de estoque). Sem APK novo, merge ou produção.

## Estado em 26/12/2026 — P0 da B762
- Matriz: `docs/ONE-ENTREGAS-P0-B762-MATRIZ-20261226.md`. Próximo passo: conferir a identidade da HML em `/api/system/release` e o APK acima de 762.

## Estado em 26/12/2026 — R13 (candidata 957c295d não homologada)
- Matriz cumulativa: `docs/ONE-ENTREGAS-R13-MATRIZ-20261226.md`. Correções na PR #33, ainda sem HML nem APK.

## Estado em 25/12/2026 — mandato "Terminal Engineering & Experience GOLD"
- Sobre a candidata homologada `4069aed7`; a candidata completa deste mandato foi enviada à HML em 25/12 (conferir a identidade em `/api/system/release`).
- Fechado na branch, com contratos em `scripts/test-terminal-import-gold.cjs`: importação sem perda e sem forma inventada (G01, G02, G04, G07, G08); troca de origem/modalidade sem perda e parcelas visíveis (G03, G05, G09); Relatórios no mesmo dia operacional de Pedidos (G06); Ligeiro responde perguntas do dia (§07); retorno com prévia e acesso em Mais (§08).
- Filtro de estoque não é mais lembrado numa entrada nova por decisão de 21/12 (M05); volta só no retorno explícito. Não é regressão.
- APK de homologação: envio à branch com `[apk-hml]` dispara `apk-hml.yml`. A execução de 25/12 parou no gate: faltam no repositório as variáveis e o segredo `DFL_HML_*` (lista em `docs/DFL-HML-ANDROID-INFRAESTRUTURA-20261221.md`). A variante não tem servidor nem Epoch1.
- O MASTER GOLD chegou depois, em duas partes (261 páginas); o fechamento está na seção seguinte.

## Estado em 25/12/2026 — MASTER GOLD e adendos (cumulativos)
Adendos: Residual Closure, Parallel Homologation, Absolute Surface Coverage, Ligeiro Intelligence Fidelity, Semantic Iconography Fidelity e Visual Fidelity Mais & Loja. Cobertura rota a rota em `docs/ONE-MATRIZ-COBERTURA-20261225.md`.
- Central de Alertas: lista sem caixas aninhadas; ler não resolve; lembrete adiado diz por que voltou; "Ligeiro" só em linha com análise; prioridade de reposição pela mesma autoridade da busca e da central do Ligeiro.
- Relatórios: Destaques identificados como Ligeiro; Financeiro, Entregas/motoboys e Qualidade com diagnóstico quando há dado.
- Ícones: `components/stock/SemanticIcon.tsx` é a fonte de ícone de categoria e produto; fornecedores usam a mesma paleta. Sem tipo salvo, o símbolo é sugerido pelo nome, só na exibição.
- Loja (C09) e Mais (C05): reordenação, grupos e ícones.
- Aberto: conferir L01–L28 um a um contra o app atual; modais não capturados (lista na matriz); medição de desempenho em aparelho; GR07–GR10 e itens do caderno sem certificação própria.

## Estado em 25/12/2026 (noite) — fechamento de engenharia e adendo iFood
- Caderno visual: V41, V43, V44, V45, V46, V66, V71, DS48 e DS49 conferidos em tela de 390 px (emuladores). DS49: atribuição de vários pedidos a uma rota ainda não iniciada (`lib/operation/batch-route.ts`).
- Pedido que voltou à loja: a ficha oferece "Resolver retorno"; concluir exige motivo, verificado no app, na conferência com o servidor e na integração (`lib/operation/returned-handover.ts`). O Site não finaliza um retorno aberto. As regras do servidor em `app/api` ainda não estão publicadas.
- Estoque: ativo × arquivado × legado é decidido só por `readStockProduct` (sincronização e cache local).
- Combinado do Site: horário aparece como "prefere … (não confirmado)", sob "Pedido pelo cliente"; o Entregas HML publicado ainda não lê o envelope.
- iFood pago antecipado (regressão de `e70bcd56`, corrigida): pago explícito sem forma vira Pix pago só no iFood; pendente, contraditório, "cliente paga" e troco não viram pago. Contratos em `scripts/test-one-ifood-prepaid.cjs`. O app não registra nem concilia o repasse da plataforma.

## Estado em 22/12/2026
- Engenharia: branch `claude/epic-fermat-is4y8s`, PR #33. Sem merge e sem push em `main`.
- Persistência local em IndexedDB (Dexie), aviso de envio pendente e prova de durabilidade: `docs/ONE-PERSISTENCIA-LOCAL-20261222.md`. Falta conferir em aparelho físico na homologação.
- Candidata HML publicada: commit `64387f67`. Preservar até nova autorização; commit com `[hml]` publica, então só com autorização.
- Pendentes de autorização ou de terceiros: APK, assinatura, publicação, merge, homologação física, certificação independente, retentativas.
- Convergência com `engineering/one-absolute-intelligence-gold` (`dcfc7b8f`) feita na branch em 22/12. Itens que dependem do Site estão marcados na matriz; o fence de revisão comercial não existe na `main` do Site.
- Decisão do proprietário em aberto: como registrar o pagamento quando o troco passa do fundo. Contrato vigente: o acerto espera a devolução de tudo que os clientes entregaram e não guarda como o troco excedente foi pago. Pix da loja: confere. Dinheiro de outros clientes: volta menos, sem ser retenção (na conferência manual seria contado como retido). Dinheiro do motoboy: a loja deve a ele. Até haver política, a tela sinaliza e nada é lançado sozinho.
- Keeta passou a amarelo em todas as superfícies (guarda `test-one-channel-identity`). Em pedidos do Site, urgência, código e itens de preparo voltaram a funcionar sem conexão; homologar a reconexão.
- Nenhuma área está congelada, inclusive Acerto (ver `AGENTS.md`).
- Experiência ainda não revisada tela a tela: estados de carregamento, erro e sem conexão; revisão visual (não só geométrica) em 390, 412 e 430 px; texto técnico em telas administrativas de diagnóstico; imagens e mensagens geradas sob a Governança V2.

## Guardas fora do pré-APK (22/12/2026, classificadas)
549 scripts em `scripts/`, 138 fora do pré-APK, 58 falhando na leitura sobre `1c3b3ffb`.

**Defeito real (1, corrigido):** o aviso de baixa mandava usar "Sincronizar Site", botão que não existe mais; agora nomeia "Reprocessar integração do Site". `test-v17-3-r2-recovery-action` e `test-reverse-worker-runtime-v1` (cerca de sessão financeira) foram atualizados e entraram no pré-APK.

**Dependência ambiental:** `audit-stock-*`, `audit-v24-8-r4a`, `audit-v111-r67` (credencial administrativa ou `/root/storage`); `*-emulator` (biblioteca de regras e emulador próprios); `test-one-firestore-durability-browser`, `test-one-real-tracking`, `test-one-kitchen-visual`, `test-r85-browser-lab` (portões de CI); `test-dfl-msg-m2`, `verify-site-inbound-v56-3-r1` (clone do Site em caminho fixo); `verify-p360-android-generated` (projeto Android gerado).

**Contrato vigente, conferido no código (teste preso ao texto antigo):** recorrência de cliente e operacional, rascunho da caixa entregue ao cadastro, trava de reordenação, lembrete de rota sem repetição, divergência de expediente, unidades discretas de compra, produto zerado, motivo da compra, parada não reaproveitada, estágio antes da gravação, urgência sem trava, alocação do Site em transação, acesso à homologação de mensageria.

**Expectativa estrutural, comportamento NÃO verificado um a um:** `verify-stock-*` restantes (brain-v5b, v7 a v11c, super-v6, final, final-polish), `test-analytics-worker-v13*` (pulso de 15 min trocado por tentativa diária), `test-v112-r82-r3/r4`, `test-dfl-msg-m4/m8`, `test-pr33-audit-contract`, `test-r68-fix1-duplicate`, `audit-r73-360`, `verify-intelligence-routes-v2`, `verify-final-discharge-v1/v2`, `verify-release-candidate-v8d`, `verify-alta-*`, `verify-pre-apk-core`, `verify-toast-android-safe-top-v24-3`, `verify-v112-r70/r73`. Ausência de regressão nova não é resolução: seguem abertas. Resolvidos depois: `test-v17-1/2/3` (contrato íntegro no cliente `routeKick`, testes atualizados e no pré-APK); briefing de turno (`verify-pre-apk-core`) segue renderizado na Loja, o teste procura o texto antigo.

## Absorção do Ligeiro nas funções existentes (22/12/2026)

- Busca: pedidos esperando rota aparecem primeiro; consulta "sem rota" abre os pendentes.
- Estoque: antecipa reposição só com consumo registrado suficiente e prazo cadastrado.
- Compras: o plano mostra a última compra recebida (preço, unidade, fornecedor, data), como evidência, não cotação.
- Relatórios: variação do valor dos pedidos decomposta em quantidade e valor médio (mínimo de 10 pedidos por período).
- ONE SHARE: troco por parada na imagem do checklist; mensagens usam o nome real da rota.
- Aberto: conferir o mapa L01–L28 contra estas entregas; laboratório visual das imagens de rota unificada.

## DE04 · checklist de saída em imagem (22/12/2026)

Referência enviada pelo proprietário (proposta visual, piso de qualidade). Aplicada em `lib/route-share-card.ts`: indicadores, valores previstos por forma, paradas com cobrança e troco, ID/código iFood no próprio pedido e "Ligeiro · Antes de sair" só com pendências reais. Corrigido de passagem: o total a receber somava pedidos Pix duas vezes. Regras financeiras e motor de caixa inalterados. Mensagens: checklist em texto com o mesmo aviso de falta de troco e cabeçalho; no acerto, o total em espécie do cenário é dito como estimativa.

## DE05–DE07 · primeira aplicação (22/12/2026)

Feito: "Operação de hoje" com indicadores e atenções nomeadas (mesma autoridade da Central); dinheiro nas rotas em superfície única com a própria conta e troco complementar como previsão a conferir; seletor compacto de equipe; rota recolhida diz o que conferir; "Fundo de troco" como nome único.
Mantido de propósito: os cartões de pedido dentro da rota (padrão que o proprietário mandou preservar).
Descobertas a tratar em sequência: rota expandida ainda tem caixa de progresso com três filtros mesmo sem nada concluído; "Desempenho" e a distribuição por modalidade empilham caixas; aplicar os princípios a Rotas, Loja e Relatórios.

## DE08 · número comercial nos cards (23/12/2026)

Feito no cartão de pedido da Home e da rota (`DeliveryCard`). A conferir em sequência: cartões de Pedidos, detalhe da rota, caixa de entrada e histórico, para a mesma posição e hierarquia.

## DE09–DE15 · em curso (23/12/2026)

Regra anti-congelamento em AGENTS.md. Ordem: DE15 (linha única de pedido), DE10 (rota contínua), DE09 (fase), DE11, DE14, DE12/DE13; depois estender a Pedidos, Loja e Relatórios. Cada item só conta como feito com captura conferida.

Estado DE09–DE15 (23/12/2026): aplicados na Home (linha única de pedido, rota contínua com resumo por fase, desempenho sob demanda, operação tranquila, histórico com horário e valor). A estender: Pedidos, Loja, Relatórios, detalhe da rota e demais superfícies equivalentes.

## Maturidade visual transversal (23/12/2026)

Causa encontrada: Inter e Poppins eram declaradas e não carregadas; o aparelho usava a fonte do sistema e o laboratório, não. Corrigido com Figtree hospedada no app e nas imagens, pesos e bordas calibrados nos tokens, Ligeiro com identidade única (inclusive na imagem de checklist), Pedidos em lista, indicadores de Loja/Relatórios sem caixas coloridas.

`b3a102cb`: gate local, CI e laboratório de navegador (320–430 px) verdes. `c0a1852a`: gate local verde; prévia da mensagem formatada e imagem de checklist.

Ainda abaixo do padrão: cadastro de pedido (leitor iFood), cartões aninhados no detalhe da rota, modais/menus/formulários sem revisão visual tela a tela, imagens de acerto e de ganhos sem conferência renderizada, mensagens.

## Candidata HML intermediária (23/12/2026)

Publicação pedida pelo proprietário para a auditoria do Muse. Código certificado: `5eadd366` (gate local com 416 suítes, CI completo e laboratório de navegador 320–430 px verdes); o commit marcado difere dele só neste registro. Antes de qualquer seed, reset ou restauração hospedados: `status` do Muse aprovando os gates. Sem merge e sem publicação produtiva.

## Cobertura HML e APK 757 (23/12/2026)
- APK candidata 757 gerada de `14b36f06` (run 51304497426), entregue ao proprietário para homologação física. Não muda com a infraestrutura HML abaixo.
- HML web passa a abrir o app real para contas de teste autorizadas (perfil Epoch1/FIN01, revogação por UID e provas em `DFL-HML-AUTORIDADE-PERMANENTE-20261221.md`). Pendências do proprietário: `DFL_TRACKING_HML_TESTER_UIDS` no projeto HML e publicação das regras mescladas no `dfl-finance`.
- 23/12/2026: proprietário autorizou o deploy `[hml]` da candidata integral antes da publicação das regras. Sem GO integral até as regras definitivas (arquivo cumulativo do Site) e os testes hospedados. Sem merge e sem produção.

## Protocolo de sucessão e especificações aprovadas (23/12/2026)

Quem assumir lê `AGENTS.md`, inclusive "Especificações aprovadas", e herda todos os requisitos aprovados, com o estado de cada um. Sem prova de exercício, o estado é "aguardando certificação", nunca "certificado".

### Estado em 23/12/2026 (frente corretiva após o parecer Muse)

| Requisito | Estado |
| --- | --- |
| Importação em lote, número repetido e troco (ME01–ME03) | implementado, aguardando certificação (c9f282be) |
| D04: encerramento humano do retorno com reembolso registrado | implementado para pedidos manuais e de plataforma, aguardando certificação; pedido do Site é cancelado pelo Admin do Site. Os relatórios mostram os reembolsos (conferido no código em 24/12); o caixa da rota não é abatido porque a devolução é feita pela loja, não pelo motoboy. Tela ainda não conferida visualmente |
| Integridade em retentativas (estoque, remuneração, caixa) | parcial: certificado em teste de comportamento (devolver, reenviar, concluir, desfazer, repetir); 25/12: decisão, aceite, atualização, encerramento e reembolso passam a exigir a versão lida (antes o último aparelho sobrescrevia o registro, inclusive um reembolso); exercitado no navegador com emuladores (alteração de outro aparelho recusada com aviso; encerramento com devolução pendente gravado). Exigem conexão. Não exercitado: correção depois de acerto registrado |
| Projeções zeradas (compra → estoque → preços → entrega → acerto) | jornada reproduzida no app com emuladores; causas corrigidas: "Conferido" no formulário prendia a compra fora do saldo; recebido sem lançamento sumia da reposição; custo desconhecido aparecia como R$ 0,00; regra de pagamento sem valor era salva e exibida como bruto R$ 0,00. Saldo, preço e valor conferem em sessão nova. O "0 paradas" não se reproduziu (1 parada confirmada). Não exercitado: compra por embalagem/peso, produto com unidade alterada depois de compras, dois aparelhos |
| Tentativa frustrada alcançável fora do Início (parecer, item 5) | implementado e exercitado com emuladores: "Não consegui entregar" na ficha do pedido e na parada da rota; devolvido sai das paradas, totais e valores a receber da rota e é listado para replanejar |
| Importação: Keeta com letras, texto rotulado e repetido no mesmo lote | implementado, coberto por teste de comportamento; lote do parecer reconstruído (o original não está disponível) |
| Responsividade 320/390/430 | medida no app com emuladores: 15 telas principais sem transbordamento horizontal nem texto cortado (dados de laboratório, poucos registros). Desempenho não medido nesta rodada |
| Movimentar estoque e produto indisponível (ME04) | parcial: becos sem saída corrigidos; o caso exato do parecer não foi reproduzido (f9981df9) |
| Diagnóstico na homologação e selo permanente (ME05, ME06) | implementado, aguardando certificação (9d9e810b) |
| Controle de detalhes da parada | implementado; conferido em captura 320 px (c96a78ec) |
| Retentativas: devolvido volta à fila e evento de tentativa | parcial: implementado atrás de DFL_DELIVERY_FAILED_EMIT, desligado (d856e071); a posição persistida já leva afterAttemptId |
| D02/D01: pedido do cliente, decisão da loja em Retornos, taxa opcional com aceite, trava de saída e evento de volta ao Site | implementado e exercitado na tela com emuladores e rota de integração assinada (pedido, taxa, aceite, reentrada, recebimento, acerto); DFL_REDELIVERY_REQUEST_ENABLED desligada. Taxa aceita entra na cobrança da parada, na mensagem e imagem ao motoboy e, se recebida em dinheiro, no acerto; o valor do pedido não muda. Relatórios (Financeiro) mostram à parte a taxa recebida e os reembolsos registrados (a venda não é cancelada nem abatida, D04). Taxa em pedido manual: o operador registra o pedido do cliente em "Atualizar informações do cliente", propõe a taxa e marca o aceite (implementado em 24/12; conferido no código em 25/12). Não exercitado na tela: recusa, dois aparelhos |
| D03 (mensagens automáticas) | não implementado; só após homologação |
| D05: link durante o pedido e 48 h após o encerramento; cada credencial vale no máximo 30 dias; renovação só pela loja | implementado, aguardando certificação conjunta; capacidade link_policy='reusable_v1' desligada; emissão automática segue de uso único |
| Ligeiro aponta pedido aberto há mais de 30 dias, sem encerrar | implementado, aguardando certificação |
| Nova rota com toque duplo; erros crus do Firebase em inglês | implementado, aguardando certificação (0ba375ff, f947005e) |
| Ligeiro transversal, ME08–ME13, mensagens e imagens | parcial (patrimônio anterior), não reconciliado nesta rodada |
| Caderno Ligeiro R6 (142 páginas) | leitura parcial: páginas 1–31, 36–37 e 49–58; L01–L28 estão todos "homologação pendente"; reconciliação não concluída |
| Identidade visual ONE R06 (ícones, PWA, favicon, login, carregamento, notificação, imagens compartilhadas, selo HML) | implementado, aguardando certificação física (S24 Ultra); ver docs/ONE-IDENTIDADE-R06.md |

## Ponto de retomada (23/12/2026, franquia semanal no fim — interrupção, não conclusão)

Código: PR #33, branch `claude/epic-fermat-is4y8s`. CI de `cc101371` aprovado (5/5). O commit seguinte (cor de abertura Android + este registro) passou só `test-brand-r06` localmente: conferir o CI. Vercel recusa publicação por limite de builds (não contornar).

Outros repositórios, mesma branch, sem PR/merge/publicação: `dfl-finance` e `vault-app` (passagem em `docs/ONE-IDENTIDADE-R06.md` de cada um). Site é de outro executor (session_01SLJ5tktuhXBD7PwPMxU81c).

Próximos passos, nesta ordem:
1. Conferir o CI do último commit.
2. Ensaio conjunto Site × Entregas: executado pelo Site, 16/16 em emuladores (contra cc101371); tela do Entregas exercitada à parte em 23/12.
3. Finance/VAULT: comparação de testes fechada (nenhuma falha nova); as falhas antigas são dos donos dessas engenharias.
4. Retentativas: reembolso já aparece nos relatórios; faltam o ensaio hospedado com o Site e o retorno ao Site da taxa recebida (aguarda o contrato do Site); flags seguem desligadas em produção.
5. Ler `GET /api/public/store` do Site quando publicado (horário público = Site; expediente operacional = Entregas).
6. Ligeiro transversal (R6 págs. 59–142, L01–L28), ME04/ME08–ME13, HV, C01–C12, desempenho não medido, plurais/idioma, leiaute desktop. D03 só após homologação.
7. Depois: próxima candidata cumulativa (sem APK só visual) e homologação física no S24 Ultra.

Decisões do dono: confirmação visual de COMMAND e VAULT antes de publicar; marca da abertura do Admin do Site (ele disse que mandaria a resposta; até lá, vale Da Família Lanches).

## Refinamento visual e convergência (23/12/2026, fim do dia)

- Feito e verificado em laboratório (390/320/430 px e computador; 430 suítes locais): Loja (C09/R4), Mais (R2), ficha do pedido, Preferências em lista, pesos tipográficos mais leves, cartões sem contorno nas telas internas, barra inferior mantida e destacada nas listas internas, leitura do cadastro do Site com sugestão do Ligeiro.
- Ainda não certificado: tema claro (o app é escuro), aparelho Android físico, teclado aberto e rolagem em cada tela interna, formulários e modais um a um, Estoque/Nova Entrega/Nova Rota/Relatórios contra o caderno R6, auditoria do Ligeiro em todas as áreas.

## Vídeos do Muse (23/12/2026) — estado por achado

Tabela histórica. O estado vigente destes achados está em "Ordem única v2", logo abaixo, que os tratou; o que segue aberto é a certificação em tela.

| Achado | Estado |
| --- | --- |
| Cinco respostas para "rotas abertas" | Corrigido: fonte única `lib/operation/open-routes.ts`; hoje e dias anteriores declarados. Falta conferir no aparelho |
| Relatório de despesas bloqueado | Corrigido: PDF no aparelho. Envio não exercitado em Android físico |
| Movimentar estoque com zero dava erro | Corrigido: conferência sem alteração |
| Último pedido "em data futura (2026)" | Não reproduzido: a lista só traz pedidos há 30 dias ou mais, e 2026 é o ano corrente |
| Fornecedores duplicados em massa | Pendente |
| Despesas sem detalhe e edição | Pendente |
| Cor da ação principal sem semântica | Pendente; aguarda o caderno visual do proprietário |
| Horários e preferências editáveis em dois lugares | Pendente |
| Equipe × Motoboys com contadores que divergem | Pendente |
| Toast cobrindo o título; seletor de endereço nativo; Caixa vazia pesada | Pendente |
| Saúde e Diagnóstico com IDs técnicos; alertas misturando histórico | Pendente |
| Ligeiro ausente em Despesas, Fornecedores, Preços, Equipe, Motoboys, Saúde, Diagnóstico | Pendente |

## Ordem única v2 (Guardian R10) — estado em 23/12/2026

Fila: `docs/ONE-ORDEM-UNICA-V2-20261223.md`. "Aguardando certificação" = implementado e coberto por suíte local; falta evidência em tela da candidata.

| Item (bloco A, Entregas) | Estado |
| --- | --- |
| Rotas abertas com uma só conta e recorte declarado | aguardando certificação |
| Importação (duplicidade, linha, troco) | aguardando certificação (correções anteriores à ordem) |
| Fornecedores agrupados sem fundir históricos | aguardando certificação |
| Equipe e Motoboys como uma gestão com duas visões | parcial: visões ligadas; contadores e cadastro seguem separados por tela |
| Despesas: detalhe, edição, exclusão e PDF no app | aguardando certificação |
| Nova tentativa alcançável | aguardando certificação |
| Movimentar estoque com saldo e quantidade zero | parcial: o caso exato do parecer não foi reproduzido |
| Inteligência sem data futura | aguardando certificação (datas futuras já são ignoradas no cálculo) |
| Um único lugar de edição de horários e preferências | aguardando certificação (horários na Loja, preferências em Preferências; o outro lado é leitura com atalho) |

| Item (bloco B, Entregas) | Estado |
| --- | --- |
| Saúde dos serviços e Comunicação com estado ou erro acionável; diagnóstico completo | aguardando certificação (VF65); "Não verificado" continua quando o servidor não tem evidência |
| Sem "servidor real" / "pedidos reais" em HML | aguardando certificação (só restam em comentários de código) |
| Faixa de homologação fixa | aguardando certificação (correção anterior à ordem) |
| Alertas sem "0 frentes" com item em atenção | aguardando certificação |

| Item (bloco C, Entregas) | Estado |
| --- | --- |
| Compra futura explicada, com o que cada contagem soma | aguardando certificação |
| Caixa de Entrada: histórico recolhido e estado vazio com ação | aguardando certificação |

| Item (bloco D, Entregas) | Estado |
| --- | --- |
| Uma cor para criar em todos os módulos (amarelo) | aguardando certificação: criar e importar em amarelo, seleção em azul, interruptor ligado em verde |
| Ligeiro em Despesas, Fornecedores, Motoboys, Preços e Saúde com fato e ação; central passa a se chamar Ligeiro | aguardando certificação (inclui Equipe e a ação junto ao score do cliente) |
| Rótulo truncado do simulador de preços | aguardando certificação |
| Seletor de endereço sem folha branca nativa | aguardando certificação (nenhum seletor nativo no código, com guarda automática) |
| Cadastro unificado (Nova entrega, Nova rota, Despesa) | aguardando certificação |
| Toasts abaixo do título | aguardando certificação |
| Minha Loja sem zeros e indicadores repetidos; Motoboys com menos blocos | aguardando certificação |

Atualização: Movimentar estoque com zero vale como conferência, sem erro e sem movimentação (aguardando certificação; guarda automática em test-ord-v2-stock-zero). Equipe e Motoboys: um cadastro, duas visões, entrada única em "Novo integrante" e mesmo total de motoboys ativos (aguardando certificação).

## 24/12 — GR07 a GR12 (critérios do proprietário)

- GR07 Equipe × Motoboys: vínculo explícito `teamMember.motoboy_id`, confirmado por pessoa e reversível; pessoa nas duas funções conta uma vez e aparece num cartão só. Sem fusão nem exclusão de cadastro. Aguardando certificação. Lacuna: a escala do expediente ainda lista as duas funções separadas.
- GR08 Despesas: detalhe, edição, exclusão e PDF no aparelho; origem real (compra ou acerto) com atalho; despesa protegida não oferece excluir. Aguardando certificação. Correção de 25/12 (conferido no código): Compras não guarda arquivo de comprovante; o que ela tem é a leitura do cupom para preencher itens (`ReceiptImportSheet`), que não se aplica a uma despesa de valor único. Não há lacuna de anexo entre as duas.
- GR09 Movimentar estoque (parecer: "Nenhum produto encontrado" com produto de saldo 10): no build avaliado (3cd0cfe3) o texto existe só no seletor de produto da compra; desde f9981df9 ele diz o motivo (arquivado ou já na compra) e a movimentação sem produto oferece a escolha. **Não reproduzido em aparelho: defeito permanece registrado como aberto.** 25/12: causa compatível corrigida (produto antigo sem a marca de ativo contava no valor do estoque e sumia dos seletores; agora só o arquivado some, sem gravar nos dados). Não comprovado que era o caso do parecer.
- GR10 Retentativas: sem evidência nova nesta rodada; contrato preservado, não concluído.
- GR12 Desempenho do detalhe da compra: o estouro local foi com servidor de desenvolvimento compilando e testes em paralelo. **Velocidade no aparelho não medida: permanece aberta.** 25/12, exportação estática com emuladores, processador 4× mais lento, 7 aberturas intercaladas: 1ª 1473 ms (estável) e 1472 ms; 2ª 371 ms e 476 ms (banco local). Estoque: 1747/1746 e 445/558. Falta o aparelho.
- Caderno estoque (24/12): V39 ficha do produto, V44 fornecedores, V45 ficha do fornecedor e V46 preços refeitos no padrão dos desenhos. Aguardando certificação (fotos pelo laboratório e aparelho). Fora do desenho por falta de dado confiável: "Coletas vinculadas" na ficha do fornecedor. V40–V43 ainda não conferidos nesta rodada.
- GR11 cores (24/12): botões de salvar e confirmar que estavam roxos ou azuis passaram ao verde. Filtros, gráficos, avatares e sugestões do Ligeiro não mudaram. Revisão do sistema inteiro: aguardando certificação.
- Observações de parecer externo (print do dono, 24/12): Arquivar e hierarquia da ficha do fornecedor ajustados. Frequência e duração da tela de carregamento no aparelho: **não medidas, pendente**.

## 24/12 — Integração Site HML (autorizada pelo proprietário)

- Leitura pública do Site: já estava no Entregas (`/api/integration/site-store`); agora envia o segredo de automação só no servidor de homologação, recusa o Site de produção na HML e o aparelho de homologação sem servidor próprio não consulta a produção.
- Falta, nesta ordem: proprietário cadastrar `DFL_SITE_HML_BYPASS_SECRET` no projeto Vercel do Entregas HML; cadastrar `DFL_SITE_INTEGRATION_URL`; publicar a candidata na HML; conferir ao vivo. **Integração ao vivo não validada.**

## 24/12/2026 — publicação da candidata na HML com a ponte do Site

- A pedido do proprietário, o executor cadastrou o segredo de automação: um segredo novo e dedicado no Site HML e `DFL_SITE_HML_BYPASS_SECRET` (Sensitive) no projeto HML do Entregas. Nenhum valor no repositório.
- Laboratório de telas 5/5 larguras e CI verdes em `f0b628ed`; a publicação inclui ainda um ajuste de espaçamento na ficha do produto.
- A leitura hospedada do Site só conta como validada depois da conferência no ar.
- Pendências visuais vistas nas fotos: V40 usa botões (não lista) para unidade e mantém embalagens e limites em caixas; V67 sem exportação no topo.

## 24/12/2026 — Adendo Guardian R10 "Preventive Engineering & Anti-Rework Gold" (vigente, sobre a PR #33)

1. Ligeiro: reconciliar L01–L28 com o que funciona de fato (presença de função, componente ou teste não conclui requisito); diagnóstico, contexto, ação, navegação e silêncio sem evidência; DFL Intelligence e Ligeiro sob uma identidade, sem motor concorrente; autoridade temporal; levar a maturidade dos Relatórios às demais telas.
2. Design System: corrigir na fundação, sem variantes locais; nenhum peso acima de 700; desenhos aprovados como piso; identidade das plataformas, cores semânticas e divulgação progressiva.
3. Reconciliar HV, VF, V, DS e L: comprovado, parcial, não implementado, depende de homologação física, bloqueado. Atualizar o caderno existente, sem documentação paralela.
4. Retentativas: operação, histórico, acompanhamento, cobrança adicional, remuneração do motoboy e mensageria juntos; preservar pagamentos, estoque, idempotência, Local First e eventos; sem mudança produtiva no BOT, só contratos.
5. Gate da segunda homologação: confrontar telas com desenhos e reprovações anteriores, com estados alternativos, navegação, carregamento, erros e ações do Ligeiro. Cinco larguras e CI verde não bastam.

Sem merge nem publicação produtiva.

Estado: peso já limitado a 600 pela calibração em `tailwind.config.ts` (`font-black` renderiza 600; sem CSS acima de 700 encontrado); autoridade temporal corrigida em `c0fa9986`; DS60/DS61 parciais em `dfe496c6`. Itens 01, 03, 04 e 05 seguem abertos.

## 24/12/2026 — acelerar sem perder qualidade (determinação do proprietário)

Lotes maiores, um laboratório por lote, escopo que termine.

Proposta de corte, a confirmar com o proprietário:
- **Candidata agora:** o que está implementado, mais correções que o laboratório apontar; publicar na HML e homologar no aparelho.
- **Depois da candidata:** acabamento das telas de gestão (V65, V66, V70–V73), Avisos (V68) e itens DS sem uso diário (DS48, DS49, DS64).

Ponte com o Site conferida no ar em 24/12: `GET /api/integration/site-store` na HML respondeu 200 com a loja fictícia do Site. Falta conferir indisponibilidade e recuperação hospedadas.

Ambiente de sessão "DFL Entregas e Site" criado (pessoal), com o endereço da HML liberado. A leitura autenticada pela Vercel criou um link temporário (23 h) na HML do Entregas.

## 24/12/2026 — adendo "Preventive Engineering, Cross-System Maturity" e aceleração sem redução de escopo

O corte proposto mais acima nesta data foi **recusado** e está sem efeito: todo o escopo autorizado permanece obrigatório.

Recebido o adendo Guardian R10 amplo (G01–G03, DV01–DV04, BA01–BA07, LI01–LI06, EN01–EN06, RET01–RET09, IN01–IN04, PF01–PF04, gate pré-Muse). Os itens BA são do executor do Site.

- RET01 (Entregas): encerramento distingue sem pagamento, devolvido, devolução pendente e valor mantido por acordo; pendência aparece em Retornos e no Ligeiro. Pedido do Site segue cancelado pelo Admin do Site (distinção operacional × comercial para ele depende de contrato).
- RET03 (Entregas): campo ausente preserva, vazio remove; repetição idêntica não reabre decisão. O lado do Site (RET02/RET03/RET04) é do executor do Site.
- DV01: `font-black` e `font-extrabold` renderizam 600 por `tailwind.config.ts`; nenhum peso acima de 700 é exibido.

## 24/12/2026 13:2x UTC — gate de evolução perceptível: identidade das publicações

- Homologação (`dfl-entregas-tracking-hml`): última publicação é `31f91eb2` (deploy dpl_Fcf1mrKj55gi7QjFffS8NxaAwsRy, 12:44 UTC). A anterior era `3cd0cfe3`, de 23/12, 98 commits antes.
- Produção (`dfl-entregas`): `d36a8789` (main, PR #32). Nada deste trabalho chegou lá; o app normal aberto pelo proprietário é o antigo por definição.
- Ainda não se sabe qual endereço ou instalação o proprietário abriu. O selo de homologação passa a mostrar a revisão.
- Pendente do gate: publicar a candidata atual e produzir o antes × depois por superfície reprovada.

## Adendo Guardian R10 transversal (24/12/2026)

Texto integral em `docs/ONE-ADENDO-GUARDIAN-R10-TRANSVERSAL-20261224.md`; vale para a PR #33.

Feito neste lote: confirmações de salvar em verde (Nova despesa, edição de entrega, rota de retorno, código iFood, fornecedor); "Criar rota" e "Cadastrar pedido" continuam amarelos porque V32 e V31D os desenham assim; cadastro rápido de motoboy unificado em `QuickDriverSheet`; asterisco de obrigatório em Nova despesa e Nova rota; DS09 reconciliado.

Em aberto: desenho aprovado do menu Adicionar (+) ainda não localizado (procurado nos prints recebidos e pelo nome nos ZIPs; faltam as 82 páginas do caderno em PDF e o conteúdo das imagens dos ZIPs; ENTREGAS-REDESIGN e AREA01 não aparecem pelo nome nos anexos desta sessão); ações do Adicionar por superfície e a folha de Equipe, inalcançável porque o botão central é oculto ali; DS05 e DS06; consumidores de FilterSheet; EN02; L01–L28; Loja; Relatórios.

### Lote 24/12 (tarde), adoção de componentes
- Feito no código, falta conferir na tela: DS05 (cliente e endereço), DS06 (motoboy nas despesas, com cadastro e confirmação), seletores de fornecedor/produto/equipe com confirmar em verde, data e horário em abas (Compras), três atalhos de endereço (V31), texto do mínimo no Estoque.
- Em aberto do adendo de adoção: V31A–V31G campo a campo (rua/número/bairro separados não existem no contrato), DS02, DS04, DS12, DS21–26, DS45–49, DS60–65, Loja, coletas, expediente.
- Desenho do menu do botão "+": não consta nos pacotes AREA01 e REDESIGN.

- Retentativas (contrato bilateral, 24/12): ausente mantém; texto vazio ou localização nula remove; `clear` continua aceito. Certificado em conjunto com o código do Site (candidata atual e anterior). Sem mudança necessária no Site.

## Lote 24/12 certificado em `a57fe962`
Tipos e suíte locais, laboratório de telas nas 5 larguras e CI do GitHub aprovados. Conferidos na imagem: Retornos, destino do cliente, data e horário em abas, Nova Entrega e Estoque. **Não conferido na imagem:** a folha "Atualizar informações" aberta (incluir no laboratório). Homologação pedida com este registro; não é certificação física.
Próximo lote: "Amanhã" não faz sentido em "Quando aconteceu a compra?"; salvar destino melhorado no cadastro; copiar só o que mudou na rota; vincular atualização com dois pedidos; "Para resolver" nas notificações.

## Candidata certificada `277e881b` (24/12, tarde)
CI do GitHub verde (inclui o laboratório de telas). Laboratório local nas 5 larguras em `2dcd3ed9`; a única mudança depois é o número comercial no aviso de outro pedido. Entraram: atualizações de rota, destino aprendido no cadastro, pedido de retorno no alerta, registro manual com o pedido certo, contato no cartão de retorno, compra sem data futura.
Publicação HML: regra do dono — janela rolante da Vercel; se recusar, repetir o mesmo SHA a cada 20 minutos, sem envios extras.
Próximo lote: envio de eventos ao Site com `x-vercel-protection-bypass` (só HML, só `*.vercel.app`, `DFL_SITE_HML_BYPASS_SECRET`; o segredo depende do dono).

## 24/12 à noite — candidata para a homologação

- A CI (inclusive o laboratório de navegador) passou em 21c932bc: toque no cartão abre a ficha, arraste à direita expande; Ligeiro com recortes; Sincronização; teclado do código; compras, fornecedores e preços revistos; contrato `locationConfirmedAt` com o Site.
- Depois dele: resumo financeiro (DS61) e compilação na faixa de homologação.
- Pendências externas: teste real do Geoapify no aparelho, APK assinado e homologação física, reauditoria do Muse. Merge e produção em HOLD.

## Paridade criar × editar — estado em 25/12/2026

| Entidade | Estado |
|---|---|
| Cliente, integrante (entregador), compra | Já compartilhavam formulário; conferidos lado a lado (compra pelo código). |
| Despesa manual | Unificada em `components/expenses/ExpenseForm.tsx`; gravação conferida nas duas. |
| Produto de estoque | Unificado em `components/stock/StockProductForm.tsx`; gravação conferida nas duas. |
| Rota | Campos unificados em `components/routes/RouteFields.tsx`; gravação conferida nas duas. |
| Entrega | Uma implementação por bloco em `components/deliveries/form/` (origem/identificação, destino, valor e cupom, pagamento, opções, barra de total, importador). Ciclo criar → conferir o gravado → reabrir → salvar sem mudar → alterar, em Keeta, 99Food, loja e iFood com recebimento pela loja. Recebimento pela plataforma (emulador com a liberação financeira simulada), pagamento dividido e lote de três pedidos iFood ensaiados em seguida: criar, reabrir sem mudar e alterar, sem efeito em outro pedido. Pagamento dividido já registrado não pode ser desfeito na edição (regra mantida). |
| Fornecedor | Criar e editar são o mesmo diálogo (`app/estoque/fornecedores`). |

### Contratos de gravação (25/12/2026)

- Campo apagado na edição voltava do banco em fornecedor, despesa e pedido (comprovado no navegador antes e depois). Corrigido também em integrante, abastecimento, motoboy, produto e compra (`patchForFirebase`, teste `test-cleared-fields-persist.cjs`). Integrante, motoboy, produto e compra ensaiados depois no navegador. Abastecimento de combustível não tem tela ligada ao formulário.
- Retirada paga que saiu com o entregador da plataforma: a modalidade pode ser corrigida sem desfazer a baixa, só com recebimento pela loja (`lib/operation/classification-correction.ts`). Passar o recebimento para a plataforma continua recusado.
- Encaminhamento de homologação: recusas e revogação testadas executando a rota com Firebase simulado (`test-hml-relay-access.cjs`); falta repetir na HML hospedada.
- Rodapé com cupom: destaque "Cliente paga" e, abaixo, total do pedido e parte da plataforma. Cartão do lote informa quando há endereços diferentes.

## 25/12/2026 — publicação na HML

Candidata certificada `35dcb911` (CI completo verde) enviada à HML de acompanhamento. Ensaios hospedados e físicos pendentes; merge e produção em HOLD.

## Adendo "Ligeiro Unified Intelligence Authority" (25/12/2026, vinculante)

Contrato em `AGENTS.md`, seção Ligeiro. Nesta rodada: compras (diagnóstico, cobertura de preços e próximo passo), integridade dos vínculos, sincronização e confirmações, saúde dos serviços, destaques dos relatórios, inteligência de preços, estoque e clientes passam à identidade única; "bairro estruturado" virou "bairro informado"; limpar o histórico técnico pede confirmação e não toca em lançamentos nem em operações sem confirmação. O botão central aparece em Início, Relatórios e Mais e não nas subtelas de Mais: comportamento por contexto, mantido.

## L01–L28: situação honesta (25/12/2026)

"Implementado" quer dizer que há código em uso na tela; nenhum item está homologado.

| Item | Situação |
|---|---|
| L01 pedido parado, L02 triagem de importação, L04 risco antes da saída, L06 janela de saída, L07 fila de preparo, L13 fila Pix, L15 pendências do fechamento, L20 anomalia financeira, L24 divergência com o Site, L26 sinal no formulário | Implementado; gate completo de cada um não ensaiado |
| L08 equilíbrio de rotas | Implementado em Rotas (25/12), com teste próprio |
| L03 nova tentativa | Parcial: cobrança da nova visita separada; replay não ensaiado |
| L09 visita compartilhada | Parcial: aviso de mesmo endereço; agrupamento N:1 não comprovado |
| L10, L11, L12 conferência, acerto explicado, troco | L11: diferença declarada no acerto com causas ligadas por ID (ou "sem causa identificada"); L12: cédulas por parada. Aguardando homologação |
| L14 caixa por certeza, L16 ruptura, L19 compra por fornecedor, L21 sincronização, L22 memória de endereço, L25 vazio explicado | Parcial: há base em uso; gate não demonstrado |
| L17 frete e remuneração | Implementado em parte (25/12, depois de a4c70a87): taxa opcional no lançamento e na edição (não informada, grátis, cobrada), lida do Site e do texto da plataforma; cartão por rota, total nos Relatórios e aviso do Ligeiro quando a taxa não cobre a remuneração por parada. Não implementado: decomposição por motivo (urgência, cancelamento) e navegação até o pedido |
| L05 custo marginal | Implementado (25/12, depois de a4c70a87): linha na escolha de rota, no lançamento e na edição; distância em linha reta; silêncio sem coordenada, com uma só rota ou diferença abaixo de 300 m. Testado em código e conferido no navegador com dados fictícios |
| L18 custo por rota | Implementado (25/12, depois de a4c70a87): valor por km opcional em Preferências; diária não é rateada por rota. Testado em código e conferido no navegador com dados fictícios |
| L23 contato proativo | Não implementado. Dependência (docs/DFL-ONE-DEPENDENCIAS-BOT.md): o Entregas não recebe a resposta do cliente nem o pedido de não receber mensagens, então não consegue cumprir o silêncio exigido; precisa de contrato com o BOT/Guardian |
| L27 saúde do link | Parcial (25/12, depois de a4c70a87): o servidor conta aberturas e a tela Acompanhamento mostra o estado. O detalhe do pedido em rota mostra a mesma linha quando há link (25/12; depende do servidor, não ensaiado ao vivo). Falta a sugestão em anomalia; abertura feita pelo operador no próprio link ainda conta |
| L28 envelope Bão-Ligeiro | Lado Entregas implementado e inativo: o Site ainda não envia. Ver docs/DFL-ONE-CONTRATO-COMBINADO-BAO-LIGEIRO.md |

## Desempenho medido (25/12/2026, refeito)

Exportação estática, emuladores, 390 px, processador 4× mais lento, mediana de 11 aberturas intercaladas entre as versões, até o conteúdo completo (ms).

| Tela | main d36a8789 (1ª / 2ª) | a4c70a87 | Lote da taxa de entrega |
| --- | --- | --- | --- |
| Início | 2063 / 555 | 2046 / 579 | 2127 / 627 |
| Entregas | 1648 / 447 | 1800 / 530 | 1733 / 522 |
| Mais | 542 / 446 | 639 / 507 | 607 / 513 |

A medição anterior (diferença de até 0,6 s) rodava uma versão inteira depois da outra e não se confirmou. O que resta é de 0,05 a 0,1 s neste aparelho simulado: mais JavaScript no carregamento inicial e leitura do banco local (60 a 130 ms simulados, no lugar da leitura síncrona anterior). Investigação de otimização (25/12, depois desta tabela):

- Separar o cálculo das frentes de atenção da tela e baixar o portão HML sob demanda reduziu o JavaScript inicial de Mais de 471 para 433 kB, mas não mudou o tempo (15 aberturas intercaladas: Mais 547 → 548 e 596 → 607; Início 2280 → 2207 e 645 → 652). Desfeito por não ter benefício comprovado.
- Perfil de processador do Início: na 1ª abertura o tempo se divide entre espera, trabalho do próprio navegador, Firestore e React; o código do app é fração pequena e sem função dominante. Na 2ª, a mesma distribuição.
- Sobra como caminho de maior porte, ainda sem evidência de ganho: mostrar o conteúdo salvo antes de confirmar a sessão (mexe em segurança de acesso) e adiar o Firestore. Não feito. Medir no aparelho físico antes.

## Contratos entre Site, Entregas e BOT (25/12/2026)

- **Retentativas:** o envio do Site (`order.redelivery_requested` e `order.redelivery_fee_accepted`) e a recepção do Entregas foram comparados no código: omissão mantém, texto vazio ou localização nula remove, `clear` também, versão repetida não altera. Falta a certificação conjunta em ambiente.
- **Mensageria 360 e campanhas:** o Entregas não envia `campaign_message` em pedido manual; o contrato do Site prevê que esses avisos saiam sem o texto sazonal. Para incluí-lo seria preciso uma consulta ao Site que ainda não existe. Pendências fora deste repositório: o BOT publicado não grava o campo e não há textos aprovados para as etapas de nova tentativa.
- **Bão × Ligeiro:** ver docs/DFL-ONE-CONTRATO-COMBINADO-BAO-LIGEIRO.md (Site ainda não envia).

## Campos, rotas e comunicação (25–26/12/2026)

| Frente | Implementado | Testes automatizados | Revisão visual (390 px, emulador) | Homologação independente |
| --- | --- | --- | --- | --- |
| DS08 campos | Sim | Sim | Parcial: falta teclado Android e escala de fonte | Pendente |
| GOLD ROTA 01/02 e caso das três entregas | Sim, em linha reta quando não há matriz viária | Sim, com pontos sintéticos | Sim | Pendente; conferir no aparelho com endereços reais |
| MSG01–MSG09 recuperação na ficha | Sim no Entregas; causa do erro relatado não determinada | Sim, com respostas simuladas | Sim | Pendente; depende de Site e BOT (ver DFL-ONE-DEPENDENCIAS-BOT.md) |

A APK 758 (a4c70a87) continua congelada e não contém este lote.

## Área de transferência e importação (26/12/2026)

Achado físico: "Colar" na Caixa de Entrada respondia "Não consegui ler a área de transferência". Causa: o app só usava a API do navegador, que o WebView do Android não libera para leitura; não havia plugin nativo. Correção: `@capacitor/clipboard` e autoridade única em `lib/native/clipboard.ts`.

| Item | Estado |
| --- | --- |
| Implementado | Sim |
| Testes automatizados (plugin e navegador simulados) | Sim |
| Revisão visual (390 px, emulador; o app só tem tema escuro) | Caixa de Entrada |
| Android real (colar, voltar de outro app, retomar do segundo plano) | Pendente: exige APK nova; a 758 não tem o plugin |

## APK B759 para homologação física (26/12/2026)

| Item | Valor |
| --- | --- |
| SHA de origem | `ad3e97adc72ac56668772a88b463f7d060054246` |
| versionCode | 759 (run 51876897540); `com.dfl.entregas` |
| SHA-256 do `.apk` | `d0c3409f5d0c205eca0095d0ed2a17a358eb3840135650f1133e8345703d539a` (28.494.978 bytes) |
| Certificado SHA-256 | `23EC9C8D4D153AB0F5D99DA3E36519A51BD1D3F116357CFCEE2C7F0826130CFB` (o mesmo da B758) |
| Perfil | Epoch1 e FIN01 ligados; servidor de produção |

Gerar a APK não encerra as pendências. Merge e publicação em HOLD.

## Web HML alinhada à B759 (26/12/2026)

A HML de acompanhamento estava em `a4c70a87` (código da B758). Este commit, só de documentação, publica nela o código de `ad3e97ad`, o mesmo da APK B759. Diferenças por ambiente: a HML usa o projeto de homologação com dados fictícios e tem a Central de Homologação; a APK usa o servidor de produção e a área de transferência nativa.


## Lotes Ligeiro após a APK B759 (26/12/2026)

Estes itens estão na branch e **não** estão na APK B759 nem na Web HML (`957c295d`).

| Item | Estado |
|---|---|
| L03 nova tentativa | Efeito em cobrança e diária visível antes de registrar; replay não duplica |
| L09 mesma visita | Só o aviso de mesmo prédio. Agrupar numa visita única mudaria a remuneração por parada: decisão do proprietário |
| L11, L12, L14, L16, L22, L25, L27 | Implementados, com teste; aguardando homologação |
| L21 sincronização | O diário de gravação guarda só metadados, sem IDs de pedido, de propósito; mantido |

Verificação de 26/12/2026 sobre esses lotes (emuladores, navegador; não é aparelho físico):
- Laboratório completo aprovado nas larguras 320, 360, 390, 412 e 430.
- Fonte a 130% em 360 px: início, nova entrega, ficha do pedido, rota, acerto, estoque, despesas, nova compra e comunicação sem transbordo horizontal.
- Teclado (altura reduzida, tratamento Android do app ativo): campos focados visíveis em nova entrega, despesas e nova compra.
- Segue com o proprietário conferir teclado e escala de fonte no aparelho.

## Candidata HML de 27/12/2026 — R15 (compras e conferência)
Conteúdo certificado no CI: `e7edde8a`. Inclui conferência em lista com revisão das divergências, compra como cesta e Ligeiro de preços. Faltam homologação física, ensaios hospedados (previsão do tempo real, Site × Entregas) e APK. Sem merge nem produção.

## Parecer Muse sobre 2ab7438 (27/12/2026)
E01–E08 em `DFL-ONE-ADENDO-R15-AUTORIDADE-20261227.md`. Abertos: E06 (decisão sobre a conta de teste ler a
previsão), E07 (certificação com o Site), tela de Relatórios em E01.

## 30/12/2026 — R19 convergência operacional final (descongelada por autorização do proprietário)

Substitui o congelamento registrado acima. 810295f8 e o APK B771 ficam como referência de recuperação.

Decisão expressa do proprietário: Site/Admin e Entregas podem ambos marcar saída e conclusão, convergindo num estado canônico.

| Item | Estado | Observação |
|---|---|---|
| C01 retorno aberto | implementado, aguardando certificação | resposta `outcome: refused` / `outcome_reason: return_open`; evento gravado, não aplicado. Com `returnResolution` da mesma tentativa, conclui |
| C02 saída e conclusão do Site | implementado, aguardando certificação | ficha diz o que se sabe; nenhuma rota ou posição é criada |
| C03 confirmação por pedido | implementado, aguardando certificação | resposta `applied/already_applied/pending/refused` (contrato fechado com o Site); envio manual nomeia cada pedido e não declara sucesso sem envio |
| C04 link privado de pedido do Site (HML) | implementado, aguardando certificação | sem depender do ensaio D05 |
| C05 marca de teste | recepção implementada | `payload.hmlSynthetic`, ignorada fora da homologação; o envio é do Site |
| C10 troco na ficha | implementado, aguardando certificação | mesma conta do caixa da rota |
| C11 previsão velha ou vencida | implementado, aguardando certificação | dito na Home |
| C12 alerta do Ligeiro | implementado, aguardando certificação | baixa vinda do Site não vira "Site sem confirmação" |
| C13 rotas antigas | já atendido | a tarefa da Home abre as rotas abertas daquele dia |

BOT: a publicação no Supabase ficou com o executor do Site. Gates locais: 533 suítes e telas a 390 px em laboratório. Sem merge nem produção.

Cenários para o Muse (dados fictícios, par novo Site × Entregas):
1. Retorno aberto → marcar Finalizado no Site: Entregas não conclui, avisa e responde pendente; resolver o retorno e conferir as duas linhas do tempo.
2. "Saiu para Entrega" pelo Admin sem rota: a ficha diz "Saída informada pelo Site", sem posição.
3. Perder a resposta de uma baixa, sincronizar de novo: um único registro, sem segunda baixa; o aviso nomeia o pedido.
4. Pedido do Site → emitir link privado (Pedido → Histórico e acompanhamento) → visitante → retorno → nova tentativa → encerramento → revogação.
5. Dinheiro com troco: ficha e conferência de saída mostram o mesmo valor.

Fechamento de 30/12: HML cae8f49eff80 conferida em /api/system/release; APK 772 (mesmo SHA, assinatura 23ec9c8d…, SHA-256 ff93c0a0…) enviado ao proprietário. Par em laboratório com o Site 8b5067e7a604 passou: retorno → "Finalizado" no Admin → conclusão no Entregas sem marcar pago, resposta `applied` no Site e marca de teste nos dois lados. Link privado de pedido do Site: a configuração gravada na HML só inclui essa origem depois de "Preparar / restaurar cenários" (ou ligar/desligar o D05) em /hml. BOT publicado pela sessão do Site com retentativa desligada (informado por ela, não conferido aqui).

## R23 — Convergência terminal (30/12/2026)

Base: HOLD R20 (par Site de119625 × Entregas cae8f49e). Candidata nova: cfcd86a2.

| Item | Situação | Evidência |
|---|---|---|
| Saída marcada pelo Site travava Caixa e ficha (#DDABFC5C) | corrigido; aguarda homologação | `test-r23-site-departure`; laboratório com Site de119625: saída → ficha → baixa na 1ª tentativa → Site "Finalizado" (applied). Nenhuma rota criada |
| Baixa que falha na 1ª tentativa (histórico) | não reproduzida | A ficha trocava o motivo por "Tente novamente"; agora mostra o motivo, e Pix confirmado pelo Site durante a tela aberta tem aviso próprio |
| Relatórios 24 × 25 | causa provável corrigida | Pedido dispensado contava como "Pendente" e não como "em aberto"; agora "Encerrado". Período/filtro do Muse não registrados |
| 19 "clientes novos" | regra conferida | Em "todo o período" todo cliente atendido é "novo"; o cartão passa a dizer "Clientes atendidos" |
| Site "dados das Entregas ainda não chegaram" | aberto | Depende de identificar com o Site o campo/evento lido |
| Clima no APK de produção | impedimento externo | `/api/weather` só existe na produção após publicação autorizada |

Contrato novo para o Site: `POST /api/integration/reports/site-summary` (assinado, só leitura, sem dado de cliente; desconhecido = null). Recebimentos por forma vêm dos pedidos concluídos e pagos; diária, da regra gravada no acerto; `complete` só é verdadeiro sem nenhum valor desconhecido.

## R23 — Entrega terminal e transição para produção (dono, 30/12)

Complemento vinculante: a candidata HML e o APK atual são intermediários; a produção exige o conjunto completo, após homologação conjunta. Distinguir defeito, limitação da HML, dependência de configuração produtiva, não implementado e não certificado. Indisponível não vira zero, e mostrar indisponível não substitui implementar.

Estado conhecido: clima na produção depende de publicar `/api/weather` (configuração produtiva); baixa na 1ª tentativa não reproduzida (não certificado); D01–D05/E01–E05, sincronização offline e itens do §7 não reconferidos nesta rodada (não certificado); o resumo para o Site é novo (aguarda uso real pelo Site).

## R22 — Convergência final para produção (30/12/2026, franquia em 97%)
Produção NÃO elegível. Sem deploy, sem APK novo, sem HML nova.
- E01 Pix: a baixa de Pix na entrega passa a avisar o Site (`test-r22-pix-baixa`, bateria 535/535). Falta: laboratório bilateral; conferir `DFL_BOT_PIX_SYNC_ENABLED` no ambiente produtivo (sem ele o aviso fica na fila); conciliar baixas anteriores sem aviso (decisão do proprietário, altera o Site).
- E02 isolamento: o contador de "não fictícios" é do Centro do Site e cobre `Pedidos` e `Cupons`. Hipótese não comprovada: pedidos feitos no checkout da HML não recebem a marca.
- E03 contadores, E05 link de visitante, E06 BOT, E07 Android, E08 regressões: não iniciados neste mandato.
- E04 Ligeiro (`filter is not a function` em DDABFC5C): não reproduzido por leitura; precisa da pilha do erro.
- Lista de baixas antigas (autorizada, somente leitura): `scripts/relatorio-pix-sem-confirmacao.cjs`. Ainda não executada: este ambiente não tem credencial do banco.
- Contrato bilateral do Pix testado em memória (Entregas 85c8ea53 x Site 5b4d5ba9): pago e sem duplicar. Aberto no Site: com `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED` desligada, confirmação posterior do Admin faz o aviso ser recusado. Não substitui o laboratório com os dois apps rodando.
- Confirmação financeira desvinculada do BOT (envio da fila e disparo na hora não exigem `DFL_BOT_PIX_SYNC_ENABLED`); o aviso ao cliente segue na chave do BOT; a proteção de isolamento da HML não mudou. Substitui o item anterior sobre conferir essa chave na produção.
- E02, informado pelo executor do Site (30/12, não conferido por este executor): os 4 "não fictícios" são Pedidos sem marca, de conta de teste, na base de homologação; causa provável, anteriores à marca (Site 8b5067e); sem evidência de contaminação produtiva. Nada apagado nem remarcado (Site e70419d5).
- Mandato "R22 Absolute Terminal Execution" (30/12): relatório de Pix antigo agora separa sem evento, pendente, falha, enviado sem conferir no Site e desconhecido, e recusa ambientes diferentes. E04 continua não reproduzido (busca, respostas e alertas não quebram com campos de pedido malformados); a tela de erro passa a mostrar a pilha para localizá-lo na próxima ocorrência.

## R22 — passagem de bastão (30/12/2026)

**HEAD:** o desta branch (`claude/epic-fermat-is4y8s`, PR #33); último código em `9e51fb28`. Nada publicado na HML nem em produção; nenhum APK neste mandato (B773 segue intermediário). **Produção não elegível.**

**Feito no código:** Pix na entrega avisa o Site na baixa; confirmação financeira sem depender de chave do BOT; relatório somente leitura de baixas antigas corrigido; tela de erro mostra a pilha. Local: 536 suítes e `tsc`. CI: conferir o do HEAD.

**Falta:**
1. E01: laboratório com os dois apps (concorrência, resposta perdida, offline, caso de R$ 19,00 genérico).
2. E02: rodar o relatório com credenciais (não há neste ambiente); decisão do proprietário sobre regularizar.
3. E03: contadores 4×7 e 24×25, retornos sem código, duplicidades, falsos zeros — faltam os recortes e telas do Muse.
4. E04: Ligeiro não reproduzido; precisa da pilha (a próxima candidata a mostra em "Detalhe técnico").
5. E05: link de visitante não emitido na HML — causa não estabelecida; emissão depende de `DFL_TRACKING_GATE1_ACTIVE` e `DFL_TRACKING_CUSTOMER_ACCESS_CERTIFIED`; D01–D05/E01–E05 sem certificação.
6. E06: evento desistido (falta o identificador) e prova do agendador em produção.
7. E07: clima só funciona em produção após publicar `/api/weather` e ter `WEATHER_API_KEY`; APK HML parado por 7 variáveis `DFL_HML_*` ausentes no GitHub.
8. E08: regressões ampliadas não iniciadas.

**Ordem de publicação:** fechar itens acima → CI verde no HEAD → compatibilidade com o HEAD do Site e ordem/rollback das regras (`docs/DFL-ONE-R19-CONVERGENCIA-MUSE-20261229.md`, no repositório do Site) → autorização → produção pelo Vercel MCP → APK do mesmo SHA → Muse em produção controlada.

## R22 — publicação na HML (30/12/2026, autorizada pelo proprietário)
- Certificado: `31edc615`, todos os checks obrigatórios verdes (chromium, firestore-emulator, search-and-regression, build estático, hml-tracking-gate).
- A HML só constrói commit com `[hml]` (o pedido direto do SHA foi cancelado pela regra de build). Este commit muda apenas este documento; o código publicado é o de `31edc615`.
- Compatibilidade com o Site `83d9182a` (no ar como `b8718349`, segundo o executor do Site): contrato do Pix em memória, confirma uma vez, sem duplicar, BOT ligado e desligado, inclusive confirmação posterior do Admin. Não é laboratório com os dois apps.
- Volta da HML: deployment `dpl_7XrW2PfLsD1HhQ5VGEqRwbPxQs8y` (`9e82f7a8`).
- Sem merge, produção, reenvio de Pix antigos, alteração financeira retroativa ou mensagens reais. Pendências: as da seção "passagem de bastão" acima, inalteradas.

## R24 — sucessão causal terminal (30/12/2026)

**Estado: HOLD, checkpoint de código; não é certificação HML nem autorização produtiva.**
PR #33 / `claude/epic-fermat-is4y8s`; baseline imutável `466014623842e5eac73ac234a1b838885334a316`. Sem PR paralela, merge, deploy, APK, disparo, alteração de flags ou intervenção em dados reais. Retomar deste commit, não reiniciar o trabalho.

### Implementação e evidências locais
- Relatórios: `buildReportModel` separa explicitamente população comercial e logística DFL, cada qual com concluídos, abertos e encerrados sem conclusão; a página usa o mesmo numerador/denominador em cada grupo. Fixture reproduz 5/4/4 anterior e passa com 5/4/1 DFL; caso 24+1 encerrado sem conclusão e cliente provisório preservado. Percentuais usam maiores restos, soma exatamente 100%; grupo direto soma seus subcanais. Ajuste de quebra de texto em acertos e relatórios; GOLD visual ainda demanda inspeção real.
- Terminal: `siteTerminalAuthority` exige conclusão originada no Site, timeline inbound e recibo aplicado da autoridade original com identidade da entrega/pedido e timestamp correspondentes; limpeza transacional apenas da pendência operacional, sem nova baixa/entrega. Reconciliação global tenta encerrar pendência comprovada. Outbox verifica prova antes da reserva e marca evento logístico antigo elegível como `superseded`, não `sent`, preservando evidências. Não suprime Pix, decisões de nova tentativa ou eventos analíticos. A rota de diagnóstico continua restrita ao proprietário; UI explica indisponibilidade ao operador HML. Não foi identificado o evento histórico desistido; dead letters não selecionados pelo worker global ainda precisam de identificação e avaliação dirigida (o teste cobriu claim dirigido, não varredura automática).
- Diário: distingue histórico local, pendência local e fila de integração; não apaga histórico, não transforma diário em replay. As cinco operações sem identificação individual seguem não rastreadas.
- Rotas: rotas anteriores ainda abertas/reinseridas acessíveis por seção própria e busca por vínculo; sem mudança de competência ou duplicação na população do dia.
- Acompanhamento: revalida escopo, estado e identidade dentro da transação de emissão; teste de corrida com conclusão passa; inspeção da concessão após resposta incerta sem emissão/reenvio automático; revogação com proteção de seleção/conta; cópia verifica expiração.
- Ligeiro: teste sintético com DDABFC5C exercita adaptadores de busca, resposta e atenção e mantém resultados legítimos; crash real não reproduzido, causa não localizada, nenhuma correção especulativa nos dados. HML exige login Google; obter pilha de “Detalhe técnico” no registro real e reproduzir em sessão autenticada sintética.
- `tsc --noEmit` e `git diff --check` passaram. Bateria pre-apk inicial: 531/537; seis falhas foram corrigidas e as seis suítes passaram individualmente depois; não houve nova bateria completa. Testes dirigidos passaram: R24 causal, R16 counters (1920 recortes/4410 pedidos), R18 terminal, D05 reusable, gate HML, R22 Pix, R23 saída Site, regressões de nova tentativa/taxas/fechamento, agrupamentos, finanças, comunicação, permissões de diagnóstico e integridade de acerto (696 comparações). Não confundir teste sintético/estático com laboratório hospedado.
- Budget: sem telemetria direta da franquia compartilhada; percentuais de 6/12 não aferidos.

### Contrato bilateral e próximo gate
- Site permanece autoridade sobre conclusão que originou; assegurar recibo inbound aplicado, vínculo de IDs originais e timestamp, preservação da timeline. Não emitir novo comando de concluir, baixa ou mensagem para regularizar obrigação residual. Entregas registra resolução local e diferencia superseded de ACK.
- Site deve fornecer evidências do caso DDABFC5C (ID do evento desistido, identificadores de correlação e resultado do recibo, com dados pessoais minimizados); validar contrato em HML dos dois apps, inclusive resposta perdida, repetição e isolamento. Sem regularização retroativa sem decisão e identificação.
- D01–D04: recuperar cenários de `docs/ONE-RETENTATIVAS-PREPARACAO-20261223.md`; D05: roteiro HML e teste de link reutilizável. E01–E04 de R17: acesso/revogação, pedido encerrado sem novo link, multicanal, contadores; E05 possui escopos distintos por rodada (busca R16, link visitante R22), manter identificação explícita. Não aprovados em HML neste checkpoint; faltam emissão, consulta, atualização automática e revogação reais, contadores e permissões, agendador do BOT, prova bilateral, histórico de 5 falhas, agenda/competência, taxas/remuneração/troco/acertos, Equipe/campanhas e inspeção GOLD.
- Android: B773 intermediária, sem novo APK; assinatura, versão, identidade, Firebase, WeatherAPI, offline/cache/fila e paridade aguardam candidata e gate independente. Não publicar nem ativar automaticamente.

### R24 — retomada autenticada (30/12/2026)
- Checkpoint remoto anterior `fe865ba555ae0094a3dc82c8ca63d6d1d11f61cc`, árvore idêntica à testada. A HML ainda servia `4660146` às 13h37–13h43, operador Muse Homologação, selo dados fictícios.
- DDABFC5C: busca real por código no Início (submit) e em Relatórios (clique no resultado) encontrou exatamente o pedido e abriu ficha. Pix R$20,99 confirmado, conclusão Site 09h08, oito eventos da timeline; sem crash ou erro de aplicação observado nas duas consultas. Não existe stack nova do crash anterior, nem prova de causa do `sort`; não declarar resolvido. Divergência de apresentação/ranking comprovada: resultado exibia o ID técnico inteiro, em vez do código da ficha. Busca passa a usar referência comercial canônica como identidade exata, sem relacionar códigos ambíguos e sem join por referência curta (join permanece IDs internos). Teste com ID técnico longo, código curto e colisão; normalização tolera campos comerciais não textuais.
- Relatórios HML baseline 7 dias: 36 pedidos = 23 logísticos DFL + 13 outros; card DFL misturava 23 totais/11 concluídos/23 abertos (estes comerciais). Comercial 23 pendentes + 12 concluídos + 1 encerrado = 36. Corrobora defeito já corrigido no checkpoint; não é teste da nova candidata.
- Diário neste perfil: 0 confirmadas, 0 pendentes, 0 falhas, sem histórico da sessão do Muse anterior. Não houve limpeza; 27/0/5 anterior não pode ser reconstruído a partir de outro armazenamento. Saúde dos serviços informa restrição da conta proprietário; rastreio DDABFC5C retornou Não autorizado sob Muse (somente consulta, sem bypass).
- BOT: adicionada varredura estritamente de disposição para dead letters, página <=20, cursor rotativo, execução pela cadência de tracking existente. Revalida estado dentro da transação, prova inbound exata, origem, identidade e instante do evento não posterior à conclusão; nunca chama relay, mantém tentativas, distingue superseded de ACK, não toca financeiros, análises ou decisões de reentrega. Teste prova encerramento, segunda passagem sem duplicação e preservação de evento futuro/Pix. Evento exato anterior continua desconhecido; operação real desta nova candidata não aferida.
- Acompanhamento HML baseline: DDABFC5C encerrado bloqueia nova emissão; fixture dfl-hml-acomp-preparando permitiu emitir acesso de uso único 90 min e indicou cópia; revogação confirmada no servidor. Nenhum token exposto nem WhatsApp acionado. Clipboard da automação não entregou conteúdo: cliente externo, sessão, autoupdate e reuso não aferidos. Conferência técnica A–E do fixture mostrou eventos confirmados (3), projeção válida, configuração de link presente, laboratório sem mensagens, modo ativo; não equivale a D01–D05/E01–E05.
- Bateria consolidada: 535/537 na execução; dois loaders legados não conheciam a nova dependência real de apresentação. Adaptados para carregar a implementação real; ambos retestes passam (R85 + R245, 131 verificações). Teste systemic search, R24 causal, R18 terminal e TypeScript passaram; nenhuma outra falha na bateria. Alteração em allowlist do benchmark para dependências reais; não alegar desempenho sem medição. Não repetir a bateria inteira apenas para retestar loaders já confirmados.
- HOLD: causa do crash intermitente, evidência de evento antigo, cinco recibos do aparelho original, D01–D05/E01–E05 completos, paridade Web nova candidata/Android, GOLD e laboratório bilateral ainda exigem gates. Sem produção, sem alteração de flags ou mensagens reais, sem APK novo. A leitura da HML atual não certifica o novo HEAD.

### R24 — evidência da candidata `ca7b7d6832302fafd31c130f7d2bc74faeef1b38`
HML build `dpl_92L3y83WwscnKRS8uddvQw7tHyDC`; selo exibido ca7b7d6, perfil Muse, dados fictícios. Preview do projeto produtivo `dpl_9J9YnUfa4AhVSpz5wNrRkCRHCGpD` CANCELED, sem deploy produtivo. Busca DDABFC5C mostra a referência curta, um resultado direto e cliente vinculado; submit abre a ficha com o mesmo Pix e conclusão. Sem crash nessa rodada; causa do erro original continua não comprovada. Relatórios hoje: comercial 9=5+4, DFL 6=5+1; últimos sete dias: comercial 36=12+23+1, DFL 23=11+11+1. Confirma correção dos denominadores no ambiente hospedado.

Achado vizinho comprovado: gráfico compartilhado Formas de pagamento exibia 44%+44%+11%=99% para contagens 4/4/1. Origem 56+44 e logística 67+33 já fechavam. Promovida distribuição por maiores restos a autoridade comum (`percentage-allocation.ts`), utilizada nos gráficos compartilhados/legado, origem e resumo executivo; gráfico truncado mantém denominador da população inteira, sem redistribuir categorias omitidas. Fixture 4/4/1 passa em 45/44/11, outras distribuições e subconjunto testados. Seis suítes dirigidas de relatório, inteligência e R24, TypeScript e diff aprovados. Não alegar que os testes da candidata anterior validam este ajuste visual até confirmar SHA servido.

## R25 — Sucessão bilateral Gemini (30/12/2026)

**Estado:** Entrega de engenharia concluída na PR #33 (`claude/epic-fermat-is4y8s`), em conjunto com Site PR #188 (`claude/dazzling-brown-nhjuyu`, HEAD `b8718349b77b59a5a90d068514565686534cc2bc`). **HOLD** até homologação independente do Muse e autorização soberana para produção.

### Correção causal de CI (Entregas)
- O job `firestore-emulator` da execução `52795802655` (HEAD `fef383a1`) falhava com `Error: unexpected dependency firebase-admin/app in lib/integration/server/admin.ts` ao carregar `siteTerminalAuthority.ts` (adicionado na R24) via stub de módulos em `scripts/test-bot-sync-acceptance-emulator.cjs`.
- A mesma lacuna existia em `scripts/test-customer-identity-360-emulator.cjs`.
- Correção mínima e exata: incluído `siteTerminalAuthority` na regex do stub `./admin` nos dois scripts.

### Verificações executadas localmente (R25)
- **Entregas:** `tsc --noEmit` PASS; 19 suítes dirigidas PASS (`test-r24-causal-report-search`, `test-r18-terminal-sync`, `test-d05-reusable-link`, `test-r16-counter-authority`, `test-one-report-analytics`, `test-r299-relatorios-p4`, `test-r22-pix-baixa`, `test-r23-site-departure`, `test-one-communication`, `test-one-receivables`, `test-one-platform-paid`, `test-one-ifood-prepaid`, `test-classification-correction`, `test-one-route-strategies`, `test-muse-p0-isolation`, `test-muse-p0-finance`, `test-muse-p0-import`, `test-stock-relational-integrity`, `test-one-quality-gates`).
- **Site (`b8718349`):** `tsc --noEmit` PASS; 20 suítes dirigidas PASS (relatórios/acertos, retentativas, relay, Pix bilateral/BOT, R19 convergência Muse, R22 bloqueadores/guarda operacional, worker receipt, contact correction).
- **Contrato bilateral `site-summary` (em memória com código real dos dois repos):** `buildSiteSummary` (Entregas) → `readEntregasSummary` (Site) PASS (completo, parcial/nulo preservado como `"não informado"`, sem PII, `all: true` sem recorte de 92 dias).
- **Observação de ambiente:** as URLs HML (`https://dfl-entregas-tracking-hml.vercel.app` e `https://dfl-site-tracking-hml.vercel.app`) retornaram HTTP 302 (protegidas por Vercel Authentication) para `curl` não autenticado; o status de deploy é conferido via GitHub checks e a confirmação de `/api/system/release` e `/api/health` fica com o Muse autenticado.

### Delegações ao Muse e dependências externas
- **Não aferido (requer Muse autenticado / navegador / aparelho físico):** D01–D05 e E01–E05 hospedados, sessão visitante externa + autoupdate + revogação de link privado, crash intermitente DDABFC5C (sem stack nova; busca canônica e colisão preservadas), inspeção visual GOLD, laboratório bilateral hospedado Site × Entregas, confirmação do SHA servido em `/api/system/release` e `/api/health`.
- **Dependência externa / produção:** identificação do evento histórico desistido do BOT e das 5 falhas históricas do diário (aparelho/perfil original); publicação produtiva de `/api/weather` + `WEATHER_API_KEY`; 7 variáveis `DFL_HML_*` para APK HML; B773 segue intermediária (sem novo APK/merge/deploy produtivo).

## R26 — Fechamento causal de rota/CAS e diagnóstico `#05C2AF9E` (30/12/2026)

- **Conflito de saída e perda do checklist (4/4 → 0/4):**
  - `lib/operation/remoteOperationGuards.ts` (`isRevisionOnlyAdvance`): ignorar apenas chaves próprias com valor `undefined` (que `sanitizeForFirebase` omite no Firestore), eliminando falsos conflitos CAS sem relaxar `null`, `false`, `0`, mudanças materiais ou revisões mais antigas.
  - `components/routes/RouteDepartureChecklist.tsx`: persistir fingerprints de tarefas verificadas em `sessionStorage` (`dfl-departure-draft-v1:<routeId>`, omitindo `instructions` contextuais externas), revalidados contra `taskFingerprints` vivos e limpos após confirmar/preparar/salvar parcial ou sair da montagem.
  - Cobertura adicionada em `scripts/test-r26-operational-integrity.cjs`; validado com `test-r19-site-notice-departure`, `test-v112-r95-remote-authority` (5952 casos), `test-r266-route-departure` (119 casos) e `test-dv35-departure-task-signatures`.
- **Evidência `#05C2AF9E` (`site_81fc98ec1d7fcaa4206328f786d2cefd05c2af9e`):** nos logs de runtime do Vercel do Site HML, todos os 4 eventos (`created`, `commercial-acceptance-v1`, `status-1798659207970`, `status-1798659223652`) retornaram **HTTP `201` (`alreadyAcknowledged: false`)** do Entregas. Não é evento não entregue nem recusado com 4xx/5xx. Como `siteOrderPersistence.ts:958` retorna HTTP `201` mesmo com `outcome: 'refused' / 'stale_revision'`, resta ler o recibo `integration_inbox` de `status-1798659223652` no Firestore do Entregas antes de alterar qualquer regra de ordenação ou autoridade bilateral. (Neste ambiente não há credencial Firestore Admin: `FIREBASE_TOKEN`, `GOOGLE_APPLICATION_CREDENTIALS` e `FIREBASE_SERVICE_ACCOUNT_KEY` ausentes.)
- **Publicação HML:** `e141ca45` foi cancelado pelo *Ignored Build Step* por não conter `[hml]` no commit; este checkpoint `[hml]` aciona o build oficial de `dfl-entregas-tracking-hml` mantendo produção cancelada.
- **HOLD mantido:** sem merge, sem produção, sem APK novo.

## R27 Entregas — Terminal Causal Convergence (30/12/2026)

Baseline PR #33: `7db652c5c65f4622a49ead572e21f8011e0d63a7`. Sem merge, produção, APK intermediário ou alteração dos registros reprovados. **HOLD operacional até Muse.**

- **P0-A/C:** contrato explícito `Promise<boolean>` nos dois chamadores (Detalhes e Home); o checklist só descarta o rascunho com ACK verdadeiro. O armazenamento local v2 vincula variante/projeto Firebase, UID, rota e identidade de criação/saída; guarda somente fingerprints, inclusive a instrução contextual (que continua sem recibo externo no servidor), e preserva desmarcações. O v1 sem conta/ambiente não tem migração segura; exige reconferência única. A persistência parcial usa a revisão atual, mas envia somente fatos ainda correspondentes; CAS continua obrigatório na transação. Ordenação estável de objetos e instruções impede que ordenação de propriedades do Firestore invalide tarefas. Progresso comercial liberado não invalida todos os itens; alterações materiais/redispatch/membership mantêm revalidação.
- **P0-B:** manifesto, tarefas, checks de bloqueio pré/servidor e contagem da saída usam `routeDepartureActiveDeliveries`, inclusive exclusão de retornos aguardando reinserção. A assinatura incorpora tentativa de redispatch. Reconciliação exige mesma composição e campos duráveis; somente revisão monotônica, aviso Site admissível e carimbo administrativo monotônico, com conteúdo igual, são conciliáveis. Revisão de rota independente (cópia ao motoboy/resumo de bebidas) pode avançar; revisão de prontidão, associação, alteração material ou desconhecida não é ignorada. Códigos CAS distinguem estado/revisão da rota, manifesto vazio/obsoleto, membership, revisão/material de pedido e bloqueio. ACK de saída projeta revisão confirmada, conserva snapshot mais novo do mesmo ACK, e, após leitura autoritativa única, pode conciliar exclusivamente alteração local independente. Sem replay automático; discrepância não conciliável exige sincronização, sem novo disparo. Confirmação parcial/prontidão não retornam sucesso quando projeção não corresponde ao recibo.
- **P0-D:** Vercel HML anterior `dpl_D6pAzwUEuVmjveoUGcoeBfgDWdz6`, SHA `7db652c5`, READY. Consultas direcionadas no runtime Entregas HML por `05C2AF9E` e `status-1798659223652`: sem registros correspondentes. O checkpoint R26 já registra quatro HTTP 201 do Site; o resultado real de `integration_inbox` não foi obtido (sem acesso Firestore Admin nesta sessão). Contrato mantido: recebido/HTTP 201 não é aplicado; `applied`, `already_applied`, `pending`, `refused` distintos. Não alterada autoridade de eventos nem simulados os recibos históricos.
- **Testes dirigidos:** `test-terminal-causal-departure.cjs` executa a closure real de saída com double transacional sem rede; falha→reload→reconferência seletiva, mudança administrativa/material, primeira saída, guardas reais de retorno/reinserção/nova saída/conclusão, ACK concorrente, repetição sem novo disparo e deduplicação de visita. Não é Firestore Emulator nem homologação hospedada. R266 (119 + recuperação/ACK), R93 (260), R95 (5952), R49 (279), R66 (32), DV35, R19, R26, retorno/reinserção, R23 e R22 passaram; TypeScript e diff sem erro. Os loaders antigos passam a carregar a nova dependência real, e as asserções textuais que exigiam a lógica substituída agora verificam o novo contrato. PRE-APK registra as novas regressões.
- **Roteiro Muse (exato par de SHAs):** verificar identidade/isolamento e reproduzir a rota histórica sem editá-la; caso permaneça em montagem, capturar código CAS e checklist antes/após erro/reload; criar pedido sintético novo por Site e concluir primeiro/retorno/reinserção/segunda saída; conferir checklist após fechar/reabrir, timeline e status nos dois lados, Pix/troco; examinar recibos `integration_inbox` por evento/exato attempt e replay `already_applied` sem duplicar mensagens/remuneração. Distinguir terminal comercial de tentativa logística. Em seguida: BOT histórico e falhas do diário original, D01–D05/E01–E05, link visitante/autoupdate/reutilização, estoque/valores desconhecidos e negativos, permissões/reenvio, relatórios/contadores/saúde, GOLD operacional, WeatherAPI e paridade Web/PWA/offline/Android físico. Nenhum item não exercitado é PASS. APK e produção permanecem bloqueados.
- **Gate integral local:** 539 suítes executadas, 537 aprovadas na primeira passagem. Duas asserções textuais legadas (`test-r19-completion-label.cjs` exigia bloquear o rascunho pelo carimbo antigo; `verify-v66-route-cancellation.cjs` exigia filtro duplicado antigo) foram ajustadas para o contrato atual, sem retirar os invariantes de baixa/cancelamento; V66 testa manifesto real vazio para cancelados. Ambos os retestes aprovados. Regressões dirigidas finais, TypeScript e `git diff --check` aprovados. CI integral do SHA publicado, Firestore Emulator, Chromium e Muse hospedado permanecem gates independentes; não houve repetição indiscriminada das 537 suítes verdes. Commit marcado `[hml]` aciona exclusivamente o fluxo HML já instituído; sem `[apk-hml]`.

### R28 — residual bilateral (base 5dc9daa9)
- G02: drilldown usa os mesmos universos do modelo dos relatórios, normaliza a origem e usa referência comercial/interna rotulada; cancelados não entram no gráfico de origens. Teste sintético R24 (inclusive DDABFC5C sintético), não comprova o histórico real.
- G03: resumo bilateral distingue taxas, remuneração bruta, diária, variável, adições e acerto líquido registrados; valores não comprovados ficam nulos, inclusive entregas próprias sem vínculo de motorista. Teste R23 comprova contrato sintético; Site R28 consome campos opcionais.
- G04: mesmo seletor de compras abertas e mapa de compromissos para estoque e Ligeiro; teste de solicitação/compra/recebimento/integração/estorno, sem duplicação.
- G05: gate técnico permanece bloqueado (151 cenários sintéticos de staff e contrato R125). Ativação e acesso autenticado hospedado dependem de gate/autorização específica.
- Preservados CAS, draft, ACK concorrente e jornada dupla R27; teste terminal com transação simulada. Muse deve verificar concorrência real, recibo histórico, visitante, BOT/D-E, GOLD e permissões, além dos residuais R28. Android e produção fora desta rodada.

### R29 — Sucessão emergencial Gemini (base R28 `1c518d12`, sem checkpoint zip anexado)
- **Transporte:** GitHub HTTPS/GH_TOKEN operacional. `ONE-DFL-R29-CHECKPOINT.zip` (commits locais `e8412d7f`/`255e4f89`) não estava presente neste ambiente; correções aplicadas diretamente sobre a baseline R28 verificada (`1c518d12`).
- **R29-C01 (`lib/operation/order-composition.ts`):** `distributionLabels` agora prefixa ingredientes removidos com `"Sem "` via `removedLabel`, tanto na distribuição coletiva (`Em cada lanche: Sem presunto`) quanto individual (`Lanche 1 · Uai: Sem presunto`), evitando duplicar `"Sem "` em registros legados.
- **R29-L01 (`app/entregas/page.tsx`):** rótulo ambíguo `"Recebido"` alterado para `"Pagamento recebido"`, deixando explícito que se trata da situação financeira e não do aceite operacional.
- **Equipe/permissões:** `lib/access/staffTechnicalGate.ts` preservado deliberadamente com `readyForRelease: false` (`preparation_only`, `staffActivation: 'blocked'`).
- **Verificação:** `test-terminal-causal-departure`, `test-r26-operational-integrity` (com novas asserções R29-C01/R29-L01), `test-r24-causal-report-search`, `test-stock-relational-integrity`, `tsc --noEmit` e `git diff --check` **PASS**.
- **Par R29:** Entregas (este commit `[hml]`) × Site `8b689a786d26a37b68384a0ba54f94838ffdb07e`. **HOLD** mantido até homologação Muse e autorização soberana.


## GPT Engineering³ — sucessão 01/01/2027 (INBOX-RES-08, checkpoint parcial)
- Baseline remoto PR #33: `f4bbe4ba404c3c672e211d2309737af06d324e97`, único commit após `11a1f36a` (PIX-RES-04: selo de aceite no DeliveryCard). CI da baseline: R85 hermetic lab 53053796417 e HML guard 53053796428 concluídos com sucesso; HML alias ainda aponta `224e6f222f20a39254e9e2f86812c0468286e198` (dpl_41x3iQyPqckE2zCU3dcYdwi59Mvi). Não equivale à certificação física.
- Causa comprovada em código: Caixa carregava exclusivamente a chave local da data corrente; a limpeza preservava os dias recentes e os não resolvidos. Não existe consulta remota nessa persistência. Os cerca de 30 rascunhos reais do B779 NÃO foram lidos nem recuperados neste executor. Não limpar, reinstalar, recadastrar, mudar o relógio ou modificar registros reais. Recuperar no mesmo aparelho, variante e armazenamento mediante atualização assinada compatível após homologação; conferir IDs e recibos antes de qualquer lançamento.
- Correção parcial: leitura de todas as chaves de data do namespace existente; período padrão todas as datas, com hoje/ontem; gravação de alterações por chave original, sem mover os rascunhos ou apagar buckets; guarda de snapshot contra sobrescrever ACK; vínculo de data preservado no cadastro individual e lote; chave de dedupe comercial por origem/data quando falta ID forte. Falha de leitura bloqueia importação/lançamento em vez de declarar vazio. Não cria registros operacionais/financeiros por si.
- Ensaio local de recuperação com 30 rascunhos de 31/12, um de 01/01, colisão de número em dias distintos, ACK concorrente e chave ilegível: PASS. Ambiente sem checkout integral (Git HTTPS exige autenticação); arquivos recuperados por conector, teste local isolado com dependências de interpretação substituídas. TypeScript integral, Chromium, Firestore, caixa real no B779 e identidade de APK não certificados. CI e revisão de integração são obrigatórios. Nenhuma publicação HML/produtiva autorizada por este checkpoint, nenhum APK intermediário.
- HOLD: INBOX-RES-09/10/11 ainda requerem fechamento integral de valores, cupons e autoridade por preferência em todas as entradas; E01-RES-01, #2283E613, UX-RES-03, PIX-RES-04 (certificação), PREP-RES-05 e demais gates cumulativos permanecem abertos até comprovação. Não reduzir escopo.

### Sucessão Engineering³ — continuação dirigida (01/01/2027)
- Checkpoint INBOX-RES-08 remoto `9d0a1a00d3f9e967b57dcc120546582821a86ba2`. CI 53081908353 HML guard PASS; 53081908354 TypeScript, regressões dirigidas iniciais, Firestore Emulator e build estático PASS, mas Diff whitespace FAIL (PRE-APK não executado; corrigida causa neste próximo commit). Chromium ainda em execução no momento da anotação. Nenhum resultado é homologação física.
- INBOX-RES-09/10/11: reproduzidos com os leitores reais: iFood já lia 90 pago/pago 90 e o ID comercial de oito dígitos; a sequência 35 + Cupom 16 descartava cobrança por falta de evidência reconhecida. Keeta/99Food descartavam 90 pago sem moeda/centavos. Correção conservadora de contexto compacto e de cupom explícito, sem reinterpretar endereço, telefone ou identificador como dinheiro. Os oito dígitos permanecem em ifood_id; confirmation_code de entrega permanece independente (quatro dígitos, não inventado). Ensaio de módulos reais: três plataformas, inteiros, decimais, pago antes/depois, cupom 35 + 16 = 51, lote de 30 IDs distintos, preferência alterada por origem, 0 a cobrar em entrega da plataforma e 35,00 na entrega da loja com forma registrada. Mantém encoding histórico: receipt_authority=platform, payment_state=platform_managed, is_paid=false significa não registrar recebimento da loja; platformPaid=true e directDueCents=0. Nenhum repasse inferido. Forma não informada em entrega própria pede revisão sem marcar quitado. Cadastro novo/importação e lote consomem a preferência; edição histórica não recebe a inferência nova. Testes isolados não equivalem à gravação hospedada.
- E01-RES-01: correção remota do antecessor já está no código (coleta feeOnly sem obrigação de estoque), teste existente passou a integrar PRE-APK. PIX-RES-04: commit f4bbe4ba confirmado na PR, selo 'Aguardando aceite no Site' não afirma pagamento; falta homologar a candidata servida.
- UX-RES-03: rodapé da prévia inteligente/manual usa max do inset CSS real e fallback Android de 48px do viewport nativo, sem somar dois insets. Falta teste físico com navegação de três botões/gestos (não afirmar PASS visual); o fallback é decisão técnica conservadora, sujeito à medição.
- PREP-RES-05: bebidas da área dedicada e itens isolados comprovadamente correspondentes a essa área não são tarefas da cozinha; componentes de bebidas não são renderizados no detalhe de preparo de combo; marca histórica do combo mantida, composição/bruto e checklist de expedição não modificados. Testes de preparo e revisão nominal com módulos reais PASS localmente; é necessária homologação visual e de expedição. Mudança de bebida dentro de combo ainda pode invalidar a marca histórica, preservando a guarda existente.
- #2283E613: consultas read-only Vercel aos projetos Site/Entregas PROD e HML no recorte 31/12–01/01 pelo código comercial não retornaram logs. Não é prova de ausência de evento/erro, nem evidência de correção. Falta ID integral, recibo de integração, revisão e timeline da fonte autoritativa; acesso à base Firestore produtiva indisponível nesta sessão. Não alterar status ou reenviar evento às cegas.
- Sem merge/produção/APK/HML nova. HOLD: divergência histórica #2283E613, recuperação física real de B779, revisão das novas telas no aparelho, CI completo do novo SHA e gates cumulativos R29 permanecem não certificados. Ordem: CI/visual HML isolada -> prova bilateral -> autorização -> candidato oficial e atualização assinada sem limpar armazenamento, com rollback do deploy anterior (nunca rollback de dados reais).

### Engineering³ — evidência do APK e ajuste GOLD
- B779 comprovado no workflow oficial 52989323257, artifact 18340591645 (`DFL-Entregas-779-224e6f222f20a39254e9e2f86812c0468286e198`), digest SHA256 4ac1b903ac5b151d796ee5c908e831588a51e0d4b7c7d17254cf81d787b48c7c. O artefato não comprova o conteúdo presente no aparelho.
- HEAD 61bf82678d5b8fd8284fce9a200c25d71f9ddd11: HML guard, TypeScript, diff whitespace, Firestore Emulator, build estático/native OCR/Web PASS. Chromium FAIL em test-r85-browser-lab.cjs:1476 (cartão da Caixa 173px, limite 170px). Ajuste dirigido: manter o rótulo compacto e deslocar o resumo detalhado de cobrança para a expansão Revisar; não alterar limite/asserção. Exige nova certificação Chromium. PRE-APK ainda em execução na anotação.
- Produção Web Entregas preservada em d36a87896d6eb1d3db71244f4b8c9a9432556b3b, deployment dpl_9qjzVPtiijph1HfHk1YmuiBYj7DM; HML em 224e6f222f20a39254e9e2f86812c0468286e198, dpl_41x3iQyPqckE2zCU3dcYdwi59Mvi. Consulta UI produtiva bloqueada por login Google; nenhuma mutação. Não promover antes dos gates e autorização. Rollback do deploy não deve apagar nem restaurar base operacional retroativamente.
- PRE-APK 53082891720 completou com 10 suítes reprovadas, incluindo 3 guardas anti-select nativo (violação real), 1 fixture de identidade com data de rascunho fixa e entrega criada no relógio corrente, 1 loader de teste de composição sem a nova dependência, 3 contratos estáticos R40/R46/R47 de persistência/filter e 2 contratos de mensagens temporais. Os testes INBOX-RES-08/09/10/11 e E01 fee-only passaram no CI. Correções dirigidas deste commit: filtro com botões segmentados, resumo financeiro detalhado na expansão, fixture com mesma data (mais asserção de repetição em outra data e ID forte), loader da dependência real e contratos estáticos migrados para a persistência por bucket e predicados de data; sem reduzir o limiar visual ou desabilitar suítes. Ainda não certificado, aguardar CI do HEAD.
- HEAD ed4a94057821b95535f47d024690653cfece0a50: guard HML 53083683903 PASS; run 53083683853 build estático, OCR e Web, Firestore Emulator, TypeScript e diff PASS. PRE-APK caiu de 10 falhas para 1: test-one-experience-polish-20261221.cjs rejeitou a grafia "pendente(s)" na contagem fora do período. Correção literal singular/plural nesta nova revisão. Chromium ainda em execução no momento deste registro; o run válido anterior 53053796417 levou ~33min. Não declarar READY antes da certificação do novo HEAD; o resultado anterior não é autoridade sobre novo SHA. Nenhum APK ou deployment foi criado.

### Engineering³ — Terminal Continuation (01/01/2027)
- CI 53084225465, SHA 4c0ac040bfa0af266e0ef88a626de84c8804cbac: PRE-APK integral, TypeScript, whitespace, build estático/OCR/Web, Firestore Emulator e HML guard 53084225433 PASS. Chromium FAIL em scripts/test-r85-browser-lab.cjs:993: esperava "Pela plataforma" na prévia de importação Keeta/99Food. Ajustar asserção ao contrato soberano explícito "Pago pela plataforma"; não remover o teste (mantém ID, valor, cliente, ausência de revisão).
- B779: SHA 224e6f222f20a39254e9e2f86812c0468286e198, workflow 52989323257, NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1=true comprovado no log, chave efetiva `dfl-epoch1:dfl-delivery-inbox-v1:AAAA-MM-DD`; JSON `{version:1,dayKey,drafts:[...]}`, cada rascunho possui id, dayKey, createdAt, updatedAt, source/sourceEvidence, status, rawText, parsed, confidence, missingFields e metadados opcionais de duplicidade/recibo. O namespace sem epoch não é misturado: FIN01 protege admissão e nenhum dado financeiro legado é reclassificado. B779 salva e lê somente o dia da tela, limpeza remove exclusivamente buckets antigos (>7 dias) sem pendências (no código); uma virada de um dia não autoriza exclusão. Teste local executado com o módulo histórico exato do B779 recuperado do GitHub e os módulos atuais: 30/30 objetos de 31/12 e bytes originais preservados, limpeza legada na virada não removeu o dia, tela legada leu 0 de 01/01 e leitura atual recuperou os 30. Fixture versionada em test-inbox-cross-day-recovery.cjs reproduz o writer v1 e valida abertura sem reescrita, ACK vinculado à chave original, conflito, chave ilegível, sem efetivação automática.
- Identidade comercial: detectada lacuna entre dedupe local por dia do rascunho e ID de documento remoto antes recalculado pelo dia do cadastro. Preservar dia comercial como sufixo de ID canônico já existente para números curtos de Keeta/99Food/iFood, sem campo novo ou retroagir created_at/competência. ID iFood longo global permanece independente do dia. O store e a comparação local reconhecem o ID canônico compatível com origem/número/data válida, sem alterar históricos. Lote e formulário primário passam dia original; tentativas posteriores consultam o recibo original. Repetição em novo dia é separada; réplica do mesmo documento é rejeitada pela transação. Registros históricos não canônicos continuam dependendo da conciliação dos pedidos existentes carregados; não efetivar lote recuperado sem conferência.
- Teste Firestore ampliado em scripts/test-delivery-creation-emulator.cjs: 30 pedidos sintéticos em modalidades configuradas, três fontes, inteiros/decimais/pago antes/depois/cupons, passagem pelas closures reais addDeliveries/addDelivery, leitura independente sem cache, autoridade de recusa de repetição e número igual no novo dia. A admissão do epoch é simulada especificamente para o owner-only emulator; testes de regras de epoch real existentes continuam separados. 30 payloads locais passaram; resultado persistido aguardando CI.
- UX-RES-03: fixture descartável Chromium do componente real RouteSequenceSheet com 20 paradas, viewport 320, insets CSS simulados 0/24/64, checa padding máximo (não soma), rolagem interna e limites dos CTAs; não equivale à navegação nativa física. Config Capacitor do B779 e HEAD 4c0ac040 idêntica (package com.dfl.entregas, webDir out, sem mudança de origem WebView). Certificado APK B779 SHA256 23ec9c8d4d153ab0f5d99da3e36519a51bd1d3f116357cfcee2c7f0826130cfb. Não gerar APK intermediário, futura atualização in-place deve manter package, certificado e versão superior a 779, flags FIN01; confirmar no próprio build antes de instalar. Não desinstalar, limpar dados, mudar relógio, nem efetivar automaticamente. Após atualização autorizada, abrir Caixa > Importar > Todas as datas/Ontem, contar e conferir IDs originais e texto, comparar pedidos já registrados e tentativas incertas, parar ao detectar conflito ou ausência; não recadastrar automaticamente.
- Sem intervenção produtiva, sem novo APK ou merge. Gate HML somente após CI técnico. Acesso físico ao aparelho e base real de #2283E613 permanece pendente.
- Checkpoint ca332fd50723be572f647010d01370257b41ce02 publicado na PR #33 sem merge. Workflow 53086354007: build estático/OCR/Web PASS; regressões dirigidas e TypeScript PASS; diff FAIL por linha em branco no final de delivery-import-identity.ts, corrigida sem alterar código executável. Firestore Emulator realizou lote de 30; leitura inicial falhou na asserção de grafia da bebida (contrato de normalização existente grava KUAT 2L, fixture esperava Kuat 2L), corrigida apenas a expectativa canônica; ensaio local de todas as 30 cargas reais conferiu os campos. Isso não substitui PASS de persistência integral. Proteção HML 53086353991 PASS; endpoint /api/system/release da HML anterior confirmou HTTP 200 e SHA 224e6f222f20a39254e9e2f86812c0468286e198, sessão HML autenticada com selo de dados fictícios disponível. Candidata nova ainda não servida.
- Evidência parcial direta dos logs ao vivo Chromium 164387523939 (run 53086354007): `UX-RES-03 actual component browser layout with simulated Android insets PASS; physical WebView not certified`; 320px, insets 0/24/64px, CTAs e rolagem. Fila Firestore após encerramento abrupto também PASS. Não é resultado terminal do job nem prova física.
- 53086354007 terminou: Chromium 164387523939 PASS integral 320/360/390/412/430; novo fixture UX-RES-03 PASS e ausência da falha de rótulo anterior. Reutilizar essa evidência para o próximo commit estritamente não funcional (whitespace EOF, asserção canônica do emulador e este caderno), sem alterar script Chromium, componentes, comportamento nem dados. Workflow novo automático deve testar PRE-APK e Firestore novamente; não disparar rerun manual. HML ainda bloqueada pelos dois gates até confirmação.
- a1c30d940febdd68a7d0604c04f7fb0807ba08ae / workflow 53089756334: Firestore Emulator 164398324200 PASS (30 reais writes/readbacks dentro do emulador, três origens, autoridade configurada, cupons, dia comercial, duplicação e repetição; também regras FIN01, autenticação e Pix/outbox), TypeScript, whitespace e guard HML 53089756320 PASS. PRE-APK integral revelou oito loaders legados que não injetavam a nova dependência real delivery-import-identity ou contexto originalInboxLink/index da expressão extraída de cadastro. Corrigir exclusivamente fixtures, sem substituir asserções por mocks: loadPure/loader real, R232 verifica data original no cadastro individual e primário do lote, e data independente do adicional. Nenhuma mudança funcional após ca332fd5; seu Chromium integral permanece válido. Não declarar READY antes de PRE-APK integral.
