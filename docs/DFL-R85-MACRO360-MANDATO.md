# DFL R85 — Mandato Macro 360, auditoria cruzada (29/11/2026)

## Autoridade e estado

- Site main: 3dfbc59c32f3925e3f792c3e240e77f5b7d3589c; Entregas main: eb9b15dc2ea67a27a9071b5b5415db38e52a9501.
- Branches: `lab/r85-site-identity-20261129` e `lab/r85-entregas-360-20261129`.
- Usuário autorizou investigação e laboratório, NÃO homologou deploy em produção nem modificações de registros reais.
- Vercel Sandbox desktop bloqueado por limite do plano Hobby (402; reset anunciado 01/12/2026). Previews normais podem ficar QUEUED; não chamar isso de screenshot/QA.
- Evolution `dfl-evolution-v2` (porta 8081) com imagem `lidguard-r1` permanece intocada; jamais alterar o `evolution-api` do Financeiro (porta 8080).
- Não testar disparos em clientes reais; WhatsApp, Firestore, Supabase, pagamento e alterações financeiras somente após homologação com provas e consentimento.
- Regra: “Não se mexe em quem está funcionando”; backup seletivo, rollback, PRE-APK e contratos existentes.

## P0 — Integridade, mensageria e identidade

1. **DDD +55 no Site:** `src/lib/userProfile.ts` removia não-dígitos e cortava os 11 primeiros, podendo tratar DDI 55 como DDD ao receber +55. Normalizador isolado no laboratório, checkout/readiness/perfil alinhados; testar 10/11 dígitos e DDD 55 real.
2. **Mesmo cliente duplicado:** Site guest v2 gera ID determinístico por nome completo + telefone + endereço; editar número altera essa chave. Não mesclar homônimos nem familiares por endereço: priorizar ID externo já vinculado, revisão assistida do mesmo pedido, vínculo histórico auditável, migração manual de duplicados com rollback; preservar múltiplos endereços/telefones.
3. **Contato corrigido no pedido do Site:** alteração autorizada do número exige reconciliação responsável no Site e Entregas, sem criar outro Customer e sem alterar eventos já confirmados. O Entregas não pode sobrescrever a autoridade de mensagens Site sem trilha.
4. **Etapas canônicas de pedido:** recebido/aceito → preparo iniciado → pronto → saída → concluído; retirada segue recebido/aceito → preparo → pronto → retirado. Status independentes não podem aparentar “saltos”; estágio sem ocorrência real não pode ser inventado.
5. **Reverso Site ↔ Entregas:** ações de preparo/pronto via Entregas devem sincronizar status de Site e acompanhamento; cada alteração tem source_event_id/occurred_at/ack e autoridade única. Não repetir notificações por evento duplicado.
6. **Retirada manual/site:** quando marcar os estágios no Entregas, reconciliar os estados comerciais do Site; link, mensagens e confirmação não podem duplicar ou contradizer a cozinha.
7. **Recuperação de consentimento/telefone:** mostrar “contato existente, avisos desativados” como insight seguro; na edição oferecer seleção explícita das etapas ainda elegíveis e NÃO enviadas; nunca reexecutar mensagens com provider ack, nem enviar mensagens retroativas obsoletas automaticamente.
8. **Marketplaces com telefone:** iFood, 99Food, Keeta e retirada manual apresentam campo/consentimento quando telefone presente. Número inserido depois permite avisos *futuros* com consentimento; qualquer retroativo exige confirmação e janela útil. Respeitar políticas dos marketplaces.
9. **Edição e criação padronizadas:** mesmo modelo de campos, máscaras, etapas, ícones, validações e feedback; detalhes não úteis no topo devem ser recolhidos; exceções por plataforma só quando justificadas.
10. **Mensagens padrão ouro Site:** unificar geração/template por evento, evitar prévias de links gigantes, texto truncado ou variações de acento/identificação. Link de tracking expira, não embutir token em logs e não prometer ETA inexistente.
11. **Mensagens motoboy:** acerto, caixa/valores recebidos, troco bruto, próxima parada, conclusão e links legíveis; mensagem correta com estados de pagamento validados, Pix pago ≠ cobrança em maquininha.
12. **Reabrir e concluir de novo:** reconciliação de baixa/estorno não pode reenviar `delivery.completed` a cliente que já recebeu. Confirmar tanto no Site quanto no provedor; dedupe por ID de evento estável.
13. **Observações:** Site Admin, Site cartão e Entregas devem expor observação crítica sem precisar abrir múltiplas telas; preservar e classificar observação do pedido sem gerar duplicidade.
14. **Falhas da Evolution:** nunca presumir desconexão com HTTP 400; consultar motivo detalhado sanitizado. Nenhum teste de produção até audiência/autorização; não tocar VPS quando API/status open saudáveis.

## P1 — Operação, caixa, rotas, busca e endereços

15. **Busca 360:** um só acesso primário no cabeçalho; Home com visão operacional compacta, sem campo duplicado. Busca local sem novas leituras Firestore, por nome/rua/código/horário. Para busca genérica por nome, mostrar opção “Abrir cliente” e até 10 pedidos mais recentes; empate não abre pedido aleatório.
16. **Ficha BI relacional:** mostrar linha do tempo real (aceite, preparo, pronto, rota, conclusão, recebimento), motoboy por ID com ícone e link, rota por ID e operador responsável por ID se auditavelmente registrado. Não inventar dados antigos ausentes.
17. **Responsável operacional:** seleção opcional explícita por expediente/perfil para organização de rotas e compras; registrar `actor_uid`/quem quando houver; sem atribuição retroativa inferida.
18. **Fixação:** toast apenas depois do toque real e do commit; nunca ao reabrir Home. Testar persistência e ordenação entre aparelhos, proteção de pins, casos de multipedido e conclusão; evitar reordenação por snapshot antigo.
19. **Otimização de rota:** respeitar pins, paradas físicas únicas, origem da loja, sentido do percurso e geometria real quando validada. Distância em linha reta deve ser rotulada aproximação, nunca ETA/roteiro exato. Validar ganho versus ordem original e não aplicar rota pior sem confirmação.
20. **Controle “Marcar rota pronta”:** auditar utilidade e semântica. Se for apenas checklist, nomear “Conferir saída”, não duplicar pronto comercial. Início de rota é evento distinto e consciente.
21. **Cards de pedido e retirada:** clique no card abre ficha. Expansão deve ter affordance explícita. Remover olho redundante se não adicionar ação; todos canais com origem/pagamento/cliente/etapas. Concluídos e retiradas com legibilidade e histórico acessível.
22. **Dinheiro da rota:** copiar mensagem deve apresentar “Todas as entregas da rota” e “Somente pendentes”. Se opção todas, incluir dinheiro de entregas já baixadas e sinalizar valores já recebidos para não cobrar duas vezes; não omitir silenciosamente R$ 50.
23. **Acerto motoboy:** simulação substitui valores no *mesmo* card principal com indicação forte “SIMULAÇÃO, NÃO QUITADO”, sem painel duplicado; prévia confirmada continua separada do ledger. Revisão de imagens detalhada/resumida, paginação, texto, nomes, totais, WhatsApp e memória canvas.
24. **Retornos físicos:** diferenciar tentativa física, baixa comercial e tarifa de deslocamento; nenhuma remuneração automática se não autorizada.
25. **Endereços:** pesquisa parcial de “Rua 15” e bairros reais; geocodificação assistida com endereço manual respeitado. Corrigir bairro não deve apagar Maps URL validado se coordenadas/rua/número não mudaram. Conflito de bairro deve pedir confirmação, não forçar referência fictícia.
26. **Bebidas:** normalizar apresentação “1x COCA-COLA 2L” → “COCA 2L” somente na visualização operacional, preservar quantidade, unidade, conteúdo original e importação; não confundir combo e bebida avulsa.
27. **Pix:** mudança para pago exige evidência/ação explícita; mensagens e card deixam de instruir cobrança depois de quitado.
28. **Estoque/compras fracionadas:** registrar 5 pacotes × 300 g = 1,5 kg; custo por pacote e por kg calculados com arredondamento, impostos/descontos explícitos; respeitar unidade de inventário e custo histórico, sem lançamento duplicado.
29. **Desempenho:** reduzir recomputação em buscas, listas, Home; evitar reload ao navegar/voltar e digitar; preservação do scroll; toasts em ações de rede apenas após confirmação e rollback quando falhar.

## P2 — Visual premium, pessoas e inteligência

30. **Home:** harmonizar cards, métricas e alertas de prontidão. Filtro de motoboy fixo e compacto; evitar link de acerto duplicado em cada card se já está no resumo.
31. **Loja:** eixo da operação diária (cozinha, Site, plataformas, retirada, estoque, compras, despesas, equipe). Favoritos e acesso rápido com menos rolagem.
32. **Mais:** preferências, equipe/acessos, integração técnica, comunicação, diagnósticos e configuração; não duplicar trabalho diário.
33. **iFood/99Food/Keeta:** popover de confirmação minimizado só se estado e necessidade justificarem; política uniforme entre canais, operador pode manter expandido sem perda ao voltar.
34. **Perfil visual:** biblioteca Lucide com seletor opcional de ícone e cor nos cadastros de motoboy e cliente; não atribuir gênero automaticamente por nome/foto. Foto futura somente como recurso separado e consentido.
35. **Inteligência Clientes 360:** carteira ativa/inativa por janelas claras, recência, frequência, ticket, totais, canais/horários observados, históricos incompletos, duplicados para revisão humana. Nenhum score de crédito, punição, presunção de fraude ou disparo automático.
36. **Site Admin:** observações visíveis, acompanhamento, pedido, cliente, equipe e estados sem cards vazios e sem links gigantes.
37. **Relatórios/motoboy:** visão BI relacional com pedidos, routes, operadores, motivos; ações ligadas por IDs estáveis e sem textos soltos inacessíveis.
38. **Pagamentos, trocos e comprovantes:** cada componente expõe base utilizada e “dinheiro bruto recebido”, “troco”, “devolução à loja”, “valor da venda”, “diária”, nunca os mistura.

## Gates e homologação

- **G0** Main de ambos repositórios imutável, branches nomeadas e base SHAs confirmados.
- **G1** Testes herméticos de telefone brasileiro, histórico/identidade, busca por nome/ID, origem, fluxo de mensagens, pins, dinheiro bruto e rotas.
- **G2** tsc --noEmit, lint quando disponível, Git diff --check, suites R78/R79/R84/PRE-APK existentes; não contornar gates legados.
- **G3** Laboratório isolado **sem dados reais, credenciais de produção ou env de disparo**; simular payloads e demonstrar UI no aparelho/preview. Desktop Vercel indisponível por 402 até reset anunciado; NÃO alegar screenshots reais.
- **G4** Homologação cruzada Site→Entregas→Site, idempotência sob eventos fora de ordem, baixa/reabertura, testes de locale e horário SP. Telefone WhatsApp de teste somente com número explicitamente autorizado.
- **G5** Publicação faseada Site antes do Entregas; Worker e banco somente se mudanças concretamente necessárias e com rollback e autorização; VPS não deve ser alterada.
- **G6** APK/PWA validação Android real, visual portrait, bottom nav, status, foco/teclado, performance, acessibilidade, nenhuma funcionalidade removida.

## Evidências de código

- `src/lib/userProfile.ts` (Site) usava `value.replace(/\\D/g, "").slice(0, 11)` na função phoneDigitsBR.
- `lib/integration/server/siteOrderPersistence.ts`: `site-guest-v2__sha256(siteGuestIdentityEvidence(...))` incorpora telefone; `siteCustomerExistingEvidenceMatch` exige telefone igual.
- `lib/operation/assistant-search-premium.ts`: desempate original apenas relevância e ordem alfabética; branch R85 inclui recência dos pedidos candidatos.
- `components/home/OperationalAssistant.tsx` e `components/layout/Header.tsx`: ambos expunham Busca 360.
- `components/home/DeliveryCard.tsx`: botão do olho, toast fixação após clique e ordem/pin compartilhada no store.
- `app/motoboys/acerto/page.tsx`: simulação em bloco separado e export PNG canvas paginado.
- Dez capturas de tela físicas fornecidas pelo proprietário em 29/11/2026. Evidências visuais não são prova automática da causa em código.

## Estado atual da investigação

Mudanças feitas somente nas duas branches de laboratório: telefone do Site e ordenação/escolha da Busca 360 do Entregas. Restante do escopo permanece na fase de auditoria/implementação, **não concluído nem publicado**.


## Adendo aprovado — Organization by Design e contrato global de navegação (29/11)

- R85 é reorganização/correção do existente, não expansão indiscriminada. Novos arquivos, componentes, helpers e testes apenas quando servirem à arquitetura atual; não criar motores ou funcionalidades paralelas. Coleta R0 e demais extensões conceituais ficam condicionadas à reutilização de contratos existentes, sem implantação de subsistema novo nesta fase.
- Home: rotas e pedidos ativos acima de métricas secundárias; retirar atalho duplicado de Nova rota, pois o botão central inferior já cumpre esse papel. Preservar funcionalidades, filtro de motoboy, ações úteis, cores semânticas e Lucide.
- BI relacional navegável: contagens e indicadores devem abrir as listagens existentes com IDs, período e filtros que reproduzam exatamente a população usada no cálculo. Ex.: pedidos de um cliente por customer_id; último pedido pelo mesmo ID e data operacional; ticket médio com base e critérios explícitos. Não usar nome como chave. Estado vazio e ausência de dados devem ser explícitos.
- Contrato de navegação global: cada transição interna preserva origem real, filtros, busca, aba, scroll e acordeões. Voltar retorna à tela imediatamente anterior no fluxo real, não à página pai fixa. Ex.: Home → detalhe de pedido → cliente → voltar ao pedido → voltar à Home no mesmo contexto. Deep links sem origem confiável usam fallback por entidade; Android back, botão de cabeçalho e modal respeitam a mesma hierarquia. Validar rotas internas permitidas, evitar loops e open redirects. Não armazenar PII/tokens em URLs ou histórico auxiliar.
- Home e demais protótipos são direção visual, não obrigação de implementar atalhos redundantes. Priorizar uso real e validar vídeo/prints adicionais.
- Sem alteração na Evolution operacional, no bot Finance ou no Futstatus do colega. Não solicitar credenciais root por chat; somente investigar VPS caso evidência demonstre necessidade e acesso seguro de menor privilégio.

### Auditoria produtiva somente leitura — mensageria Supabase
- Projeto DFL - Finance confirmado; funções operacionais dfl-messaging-worker v53, ingest v37, audit v26, tracking-provider-handoff v33. Bot financeiro whatsapp-webhook separado e fora do escopo.
- Outbox com 601 registros no momento da leitura. Nos últimos 7 dias houve 9 registros failed e 7 dead_letter (contagens por origem/evento/status); 9 bloqueios de eventos antigos por conclusão e 2 casos de revisão por incerteza de cozinha manual, além de 5 outros dead_letters. Confirmar contagens e causas antes de qualquer alteração.
- Consulta de duplicidade dos últimos 30 dias não encontrou múltiplas linhas sent do mesmo order_id + event_type nos quatro tipos canônicos consultados. Não exclui duplicação por IDs divergentes, canais distintos ou envio ao provedor sem gravação de recibo.
- Worker v53 já envia linkPreview:false nesta chamada; não presumir VPS como causa. Verificar outros emissores.
- Worker v53 permite fallback de variáveis DFL_EVOLUTION_* para EVOLUTION_* e restringe proteção one-shot a grupos manuais específicos. A marcação sent não verifica receipt para todos os grupos nem erro da atualização final. Revisar separação de instâncias, ACK, retries e recuperação de estados ambíguos no laboratório, preservando entrega válida e sem reprocessar fila real.
- Auditoria não representa homologação; nenhum banco, função, fila ou serviço produtivo foi modificado.


## Adendo de homologação física — dossiê de vídeo 10:19 (29/11/2026)

Fonte: transcrição e análise quadro a quadro fornecidas pelo proprietário; MP4 não pôde ser aberto independentemente neste ambiente. Hipóteses de causa exigem confirmação em código. Todos os itens complementam a mesma R85; nenhuma expansão indiscriminada.

| Tempo | Critério de aceitação |
|---|---|
| 00:00–00:58 | Otimizar abertura e carregamento sem sacrificar consistência; uma única Busca 360 no header; indexar estoque e atalhos existentes; consultas por entidade antes de substring incidental de endereço; corrigir título de insight; avaliar refresh explícito versus gesto e conservar diagnóstico de falha; header compacto. |
| 01:00–01:58 | Loja com papel operacional, status e acesso ao Admin coerentes, pílulas com função clara; toast de expediente confirma estado real sem título/subtítulo contraditórios; Pessoas e equipe em uma única ordem estável, expandida ou recolhida. |
| 02:00–03:12 | Preferências com contraste/cores semânticas; personalização de lembretes conforme capacidade existente; Mais com conta/foto existente, crédito discreto “Desenvolvido por Álefe” e coração, preferências e sistema; mapear diferenças entre Comunicação 360/Central de mensageria e consolidar acesso sem perder diagnósticos ou permissões. |
| 03:13–03:45 | Compras: busca com escopo de mês explícito e opção de histórico completo usando consultas existentes/paginação; KPIs acionáveis, chip de filtro e rolagem; cores por categoria. |
| 03:46–05:43 | Estoque: consolidar os sete blocos sobre reposição; busca + gaveta H01 (status/categoria/pendência), KPIs como atalhos do mesmo estado de filtro, chip e scroll; revisão/conferência/compras preservadas em entradas contextuais; feedback pending imediato e confirmação real de baixa de bebida, bloquear duplo toque, rollback em falha; não remover guard existente. |
| 05:45–06:38 | Montar compra: fornecedor no topo, listas longas recolhíveis; Registrar compra e Cadastrar pedido: guard de saída não salva, incluindo Android back e navegação por abas; preservar dados no cancelamento e sem diálogo nativo. |
| 06:40–07:18 | Rotas fechadas: avaliar conferência/copiar e remover redundância visual sem eliminar operação útil; perfil/acerto contextual único; simulação altera o card principal, não o ledger; ícones por ID. |
| 07:20–08:38 | Retiradas e pedidos concluídos preservam canal, pagamento, modalidade, horário e cliente; chips separados por plataforma, recolher por chevron acessível; ID bruto não vira nome, fallback sem inventar identidade; cliente/motoboy/rota por ID; timeline usa timestamps comprovados; dois horários iguais não provam falha de persistência. Modalidade externa nunca é balcão. |
| 08:40–10:19 | Nova/Editar: header focado, eliminar banner/pílulas redundantes, numeração dinâmica das seções visíveis e contraste; parser expandido por padrão nas plataformas; 99Food sugere código apenas com padrão verificável e confirmação (nunca prever código de segurança); troco com parênteses e variantes. |
| Várias telas | Auditar safe-area e altura/padding do wrapper raiz versus páginas; preservar espaço útil para bottom nav/teclado; contrato de navegação global com origem real, estado e guard. |

### Contratos financeiros do parser
- “50 (troco para 100)” e “50 (troco pra 100)” => venda 50, dinheiro entregue 100, troco a devolver 50.
- “50 troco 10” => se contrato legado confirma troco a devolver, dinheiro entregue 60. “50 (troco pra 10)” é inconsistente (valor entregue menor que venda); exibir revisão, não confirmar automaticamente nem inventar R$ 60. Preservar input original e possibilidade de correção.
- Não confundir cartão/Pix pago com dinheiro; proteger descontos, pagamento dividido, pedido e quantidade de bebidas; testar parser efetivamente usado em Nova e Editar, além do helper.
- Não usar nome/endereço como chave exclusiva de dedupe, nem normalizar telefone truncando entradas inválidas; DDD 55 legítimo preservado.
- Crédito de conta, lembretes e demais itens dependem de capacidade existente; Rota Zero/coleta somente reaproveitando contratos atuais, sem novo subsistema.
- Critérios de saída: testes reais de navegação, filtro e guard, estados sem duplicação, mensageria bilateral e link de retirada, PRE-APK e homologação visual; nenhum merge ou deploy produtivo automático.

### Primeira correção do dossiê na branch
- app/entregas/details/page.tsx e app/entregas/page.tsx: fallback incorreto para balcão substituído pelo helper fulfillmentOperationalLabel já existente, mantendo texto próprio de retirada. Commits f2652265 e 77b560f6. Releitura e testes pendentes de certificação completa.
