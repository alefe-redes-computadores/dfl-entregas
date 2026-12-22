# Ligeiro — Descoberta de Inteligência Nativa (L01–L28)

Data: 2026-12-22 · Natureza: descoberta independente, transversal e não destrutiva. **Não é homologação, não aprova nem reprova candidata, não altera código/dados/configuração e não interrompe os executores Claude.**
Base consultada antes de propor qualquer coisa: 00 — ONE Design DNA Master; 02 — DFL Entregas & Ligeiro (E01–E10); 03 — Adendo E01 R2 (EN01–EN29, BM01–BM12, V01–V10, Freeze Design E01 com 28 estados, reconciliação R2 e critérios de nova tentativa). Convenção: **[PATRIMÔNIO]** evidência documental · **[HIPÓTESE]** manifestação a validar no HML · **[BLOQUEADO]** superfície viva inacessível nesta rodada.

## Limitação de acesso (evidência datada)

Em 2026-12-22 às 11:58 (America/Sao_Paulo), a abertura somente-leitura de `https://dfl-entregas-tracking-hml.vercel.app` caiu na proteção da Vercel: título “You Need Access”, mensagem de que um team owner precisa aprovar a solicitação, aviso de que a solicitação anterior não está mais pendente, sessão da conta fictícia ativa e botão “Request Access” **não clicado**. Nenhum login foi tentado, nenhuma conta criada, nada alterado. Causa conhecida e registrada: a autorização foi transferida temporariamente do Entregas para o Site na manhã de 22/12 por limitação de compartilhamento externo do plano Hobby. Camada seguinte também conhecida de 21/12 e não reobservada hoje: mesmo com a Vercel liberada, o app negou a conta fictícia na allowlist interna. Portanto **nenhuma superfície viva foi investigada nesta rodada**; a descoberta avançou pela via independente autorizada pelo mandato — patrimônio normativo e visual — e cada L abaixo marca o que precisa de validação quando o HML voltar. Evidências visuais citadas são as pranchas Freeze/ONE dos documentos, não capturas da candidata.

## Tese central

O Entregas já tem, no papel, quase todos os eventos de que uma inteligência operacional precisa: transições de estado com histórico, composição estruturada, caixa derivado de movimentos, estados Pix distintos, fila durável Local First, relacionamento por ID e mensageria por evento real. O que falta não é um assistente que conversa — é **o Ligeiro como camada de leitura sobre esses eventos, dentro dos componentes que já existem**: o card que mostra idade e risco, a conferência que ordena pelo que pode dar errado, o acerto que explica a própria divergência, o alerta que só existe quando há ação útil. Quase tudo abaixo é determinístico (regra + evento já exigido), sem IA generativa, sem motor redundante, sem fonte de verdade concorrente e sem custo adicional. O Ligeiro fala quando há perda evitável, dinheiro em risco ou decisão sem a informação que falta — e cala no fluxo saudável. Silêncio bem calculado é a maior parte da inteligência.

## O que já existe e NÃO é descoberta

Para não duplicar: E01–E10 (pedidos, rotas, clientes/endereços, estoque, acerto, mensagens, rastreamento, Ligeiro sem autoridade paralela, design transversal, Local First), EN01–EN29 (duplicação, observações por ID, origem, primeira tentativa, rota/expansão automáticas, central de mensagens, Pix contextual, detalhes em abas, roteirização, urgência, buscas ONE, caixa EN20, rascunho de rota, conferência unificada EN23, relacionamento EN24, endereço reutilizável, notificações EN26, compartilhamento EN27, formulário EN28, estatísticas EN29), BM01–BM12 (confirmação inicial obrigatória, autoridade de eventos, supressão de superadas, recuperação por estado, proximidade sem ETA inventado, Pix cópia ≠ confirmação, isolamento de testes) e os critérios funcionais de nova tentativa do Adendo. Cada L abaixo é **camada adicional sobre o requisito-base citado**, nunca o requisito repetido com outro nome.

## Mapa de cobertura

| Superfície | Via nesta rodada | L relacionadas |
|---|---|---|
| Pedidos, preparação, importações | Patrimônio (E01, EN10, EN28, Freeze p.15–17, 23–24) | L01, L02, L07 |
| Rotas, motoboys, visitas/tentativas | Patrimônio (E02, EN08/09/15/16/22/23, Freeze p.12–14, 25) | L03–L06, L08–L10 |
| Clientes, endereços, histórico | Patrimônio (E03, EN01–03/17–19/24/25, Freeze p.8–9, 18, 20–22) | L22, L26 |
| Acerto, caixa, Pix, pagamentos | Patrimônio (E05, EN12/13/20, BM09/10, Freeze p.4–7, 10) | L11–L15, L17 |
| Estoque, compras, fornecedores | Patrimônio parcial (E04; compras/fornecedores sem requisito detalhado) | L16, L19 |
| Mensagens, notificações, rastreamento | Patrimônio (E06/E07, EN11/26, BM01–12, Freeze p.3, 11, 19, 27–30) | L13, L23, L27 |
| Relatórios, estatísticas, configurações | Patrimônio (EN29, V05, Freeze p.26, 29) | L17, L18, L20 |
| Sincronização, diagnósticos, estados vazios/erro | Patrimônio (E10, EN05, BM07, contratos transversais) | L21, L24, L25 |
| Integração Site × Entregas, Bão × Ligeiro | Patrimônio (E08, BM02) — contrato a criar | L24, L28 |
| Superfícies vivas do HML | **[BLOQUEADO]** proteção Vercel + allowlist interna | validação de todos os L |

---

## Operação — antes e durante a rota

### L01 · Pedido órfão/estagnado por idade no estado — P0 [PATRIMÔNIO]
- Superfície/contexto: Home, cards e Central de alertas. Pedido pronto sem rota, aceito sem preparação ou “saiu” sem conclusão pode sumir numa lista longa; EN05/EN26 tratam seções e pendências, mas não a idade relativa em cada estado.
- Evidência: EN05, EN26/E01-D01; Freeze p.11 e p.27 (acionáveis × atividade).
- Manifestação nativa: selo de idade no card existente (“pronto há 18 min”) que muda de tom ao cruzar o limiar do estado; no segundo limiar vira pendência acionável na Central, com navegação por ID e a ação contextual do próprio card. Absorve: card + Central.
- Dados/contratos: timestamps de transição (já necessários a BM02/BM03), limiares configuráveis por estado. Sem contrato novo.
- Benefício: nenhum pedido esquecido em pico; a exceção aparece antes da reclamação.
- Riscos/silêncio: nunca alertar agendado futuro, `platform_managed` sob autoridade externa ou espera legítima (ex.: aguardando cliente em nova tentativa). Limiar conservador no início; dispensas registradas para calibragem manual, sem aprendizado opaco.
- Aceitação: pedido fictício além do limiar gera selo e pendência uma única vez; avançar de estado remove ambos sem ação manual; agendado futuro nunca alerta.

### L02 · Triagem de importações e revisão ordenada por risco — P0 [PATRIMÔNIO]
- Superfície/contexto: importação de pedidos por origem (Site, WhatsApp, iFood, 99Food, Keeta, manual) e revisão de clientes/endereços importados. Anomalias (endereço incompleto, item não vinculado, ID externo repetido, homônimo, apartamento distinto prestes a fundir) misturam-se aos registros limpos; o operador confere tudo ou nada, e revisa o trivial antes do perigoso.
- Evidência: E01 (preservar IDs externos), EN01/EN03/EN04/EN17–EN19, parser por origem e `platform_managed` nos contratos transversais; Freeze p.8–9 e p.24.
- Manifestação nativa: importados limpos entram direto com selo de origem; exceções vão para faixa única “precisa de revisão”, ordenada por risco determinístico (conflito de identidade > endereço ambíguo > campo faltante), cada item com motivo específico, diff lado a lado quando aplicável e decisão em um toque no formulário/seleção existentes. Pausar e retomar sem perder decisões.
- Dados/contratos: flags de qualidade por campo na saída do parser — **[HIPÓTESE]** a validar; se não existirem, é contrato interno a registrar, sem serviço novo. Deduplicação por ID externo é determinística.
- Benefício: importação em lote sem medo; erro de origem corrigido antes de virar problema de rota, caixa ou estoque; cadastro limpo sem mutirão.
- Riscos/silêncio: nunca descartar importado silenciosamente, nunca fundir homônimos/números distintos/apartamentos (EN01), nunca “corrigir” endereço/pagamento por inferência; `platform_managed` só é sinalizado, não reescrito. Dados de terceiros com finalidade clara (LGPD).
- Aceitação: lote fictício com 1 limpo, 1 sem número, 1 ID externo repetido e 1 homônimo resulta em 1 entrada direta e 3 revisões ordenadas por risco com motivos distintos; nenhum registro some nem funde sem clique.

### L03 · Exceção guiada de nova tentativa com prévia financeira em duas trilhas — P0 [PATRIMÔNIO]
- Superfície/contexto: card/detalhe após tentativa não concluída ou conclusão indevida. Os critérios funcionais estão no Adendo, mas sob pressão o operador decide sozinho entre aguardar, contatar, retornar, corrigir conclusão ou gerar nova tentativa — sem ver o efeito em cobrança e remuneração antes de confirmar.
- Evidência: Adendo p.1 (separação pedido/visita/tentativa/rota; correção sem apagar histórico; nova visita só quando efetiva; remuneração independente de cobrança adicional; preservar pagamento original; anti-duplicação por replay/duplo toque); E02. Sem desenho específico aprovado — critério funcional.
- Manifestação nativa: bloco “O que aconteceu?” no detalhe existente, com motivos operacionais (cliente ausente, endereço não localizado, recusou, conclusão por engano) e, por caminho, prévia explícita em duas trilhas: “Cliente: sem nova cobrança” / “Motoboy: nova visita remunerada”. Mensagens e acompanhamento seguem o evento real (BM02/BM08), sem emissor novo.
- Dados/contratos: eventos de visita/tentativa e regras vigentes de cobrança/remuneração. Árvore determinística, sem contrato novo.
- Benefício: decisão correta em segundos, integridade financeira visível antes do toque, histórico íntegro para acerto e relacionamento.
- Riscos/silêncio: nunca pré-selecionar cobrança adicional; correção de conclusão não pode ser atalho que apague a tentativa real; regra financeira não configurada mostra “definir posteriormente”, nunca valor presumido.
- Aceitação: para cada motivo fictício, a prévia mostra cobrança e remuneração separadas e coerentes com a regra; duplo toque/replay gera uma única nova tentativa e nenhum lançamento duplicado.

### L04 · Risco de tentativa frustrada calculado antes da saída — P0 [PATRIMÔNIO]
- Superfície/contexto: conferência de saída, cards e montagem de rota. Hoje o risco aparece na porta do cliente; sinais já existentes nunca são combinados: sem localização, referência fraca/ausente, tentativa frustrada anterior, contato nunca confirmado, condomínio sem bloco/apartamento, troco alto sem caixa confirmado.
- Evidência: E02/E03, EN20, EN23, BM08; Freeze p.15–16 e p.25.
- Manifestação nativa: na conferência existente, parada com 2+ sinais ganha linha âmbar curta com motivo e ação (“sem localização e 1 tentativa frustrada aqui — confirmar referência antes de sair?”), abrindo contato/edição por ID. Regras determinísticas, sem modelo.
- Dados/contratos: histórico de tentativas por endereço, coordenadas/referência, estado de contato, pagamento/troco. Sem contrato novo.
- Benefício: previne a visita perdida, o custo operacional mais caro, deslocando a correção para antes da saída.
- Riscos/silêncio: aviso sobre a parada, nunca rótulo sobre a pessoa; silêncio com 0–1 sinal fraco; não bloqueia a saída; sem dado sensível nem inferência socioeconômica.
- Aceitação: endereço fictício sem localização + tentativa frustrada anterior gera aviso com motivo e ação; endereço limpo não gera nada; sair mesmo assim é permitido e o aviso não reaparece na mesma rota.

### L05 · Custo marginal de inserção visível ao atribuir à rota — P1 [PATRIMÔNIO]
- Superfície/contexto: card do pedido novo e seletor de rota. EN09 preenche a rota inequívoca e EN15 roteiriza, mas com 2+ candidatas o operador escolhe sem ver o custo: uma inserção pode desviar muito numa rota e quase nada noutra.
- Evidência: EN09, EN15 (comparar antes/depois com o mesmo provedor), EN16; Freeze p.15–16 (distância comprovada no card).
- Manifestação nativa: cada rota candidata no seletor existente ganha linha discreta “+1,8 km · +1 parada · entra após #1042”; menor custo recebe selo “menor desvio”. Nenhuma atribuição automática nova — só a informação que falta à escolha explícita que EN09 já exige.
- Dados/contratos: coordenadas do destino, sequência atual, provedor de distância de EN15. Sem contrato novo.
- Benefício: menos km por entrega e menos retornos, decisão em segundos.
- Riscos/silêncio: silenciar sem coordenada confiável, com uma única rota elegível ou diferença desprezível; nunca inventar distância.
- Aceitação: com 2 rotas fictícias e destino georreferenciado, o seletor mostra Δkm e posição conferindo com o mesmo provedor; sem coordenada, nenhum número aparece.

### L06 · Janela de saída: sair agora ou esperar agrupar — P1 [PATRIMÔNIO]
- Superfície/contexto: rota em montagem e conferência de saída. Sair cedo gera rota subutilizada e segundo deslocamento; esperar demais atrasa quem está pronto. Ninguém apresenta o trade-off do momento de sair.
- Evidência: EN08/EN09/EN22/EN23; Freeze p.25–26.
- Manifestação nativa: faixa de prontidão transparente no card da rota (“4 prontos · 1 em preparação · mais antigo há 12 min · 2 pendentes no mesmo sentido”) e, havendo pendente próximo não atribuído, sugestão pontual “aguardar #1045 pode economizar uma saída”, com sair mesmo assim sempre primário.
- Dados/contratos: estados de preparação, idade (L01), proximidade (L05). Só fatos atuais; sem previsão de demanda nem ETA inventado.
- Benefício: menos saídas e rotas mais cheias sem estourar a idade do pedido mais antigo.
- Riscos/silêncio: ao cruzar o limiar de idade a sugestão inverte para sair agora; silêncio sem pendente no mesmo sentido; urgência explícita EN16 prevalece.
- Aceitação: rota fictícia com pendente próximo exibe a sugestão com os fatores; envelhecido o mais antigo além do limiar, a sugestão some e o card indica saída recomendada.

### L07 · Sequência de preparação orientada pela janela de saída — P1 [PATRIMÔNIO]
- Superfície/contexto: preparação e fila de aceitos. EN10 corrige a primeira tentativa, mas a ordem segue a chegada: pedido de rota que sai em 5 min espera atrás de um sem rota, e itens idênticos são produzidos separados.
- Evidência: EN10/E01-D05, composição estruturada E01/E04; Freeze p.23.
- Manifestação nativa: ordenação sugerida na lista existente, com motivo curto (“rota sai a seguir”, “3 itens iguais ao #1041”) e agrupamento visual de itens idênticos da mesma janela. Sugestão reordenável, não fila imposta.
- Dados/contratos: composição estruturada, vínculo pedido↔rota, timestamps. Sem contrato novo.
- Benefício: rota sai completa sem esperar o último item; menos troca de contexto na produção.
- Riscos/silêncio: não agrupar quando adicionais/observações diferem; nunca atrasar pedido antigo além do limiar (L01 tem precedência); autoridade da cozinha prevalece e dispensar não gera alerta.
- Aceitação: pedidos fictícios em rotas distintas sugerem primeiro o da rota prestes a sair e agrupam só composição idêntica, com motivo; reordenação manual é preservada.

### L08 · Balanceamento entre motoboys: carga, caixa e remuneração — P1 [PATRIMÔNIO]
- Superfície/contexto: atribuição de rota/entrega. A escolha é manual e sem visão comparada: um acumula paradas, km e dinheiro em caixa enquanto outro está livre; EN20/E05 tratam caixa e acerto depois do fato.
- Evidência: E02, E05, EN20, EN22.
- Manifestação nativa: linha comparativa por pessoa no seletor existente (“2 rotas · 7 paradas · caixa R$ 180 · livre em ~1 parada”) e sugestão de menor carga combinada, confirmável/ignorável.
- Dados/contratos: rotas/paradas restantes, saldo EN20, remuneração acumulada E05. Sem localização em tempo real — isso seria contrato novo e está fora da proposta.
- Benefício: remuneração mais justa, menos caixa concentrado, retorno mais rápido de quem está leve.
- Riscos/silêncio: silêncio com um único motoboy ativo; sugestão não vira escala automática (pausa e problema na moto só o operador sabe); caixa só nas superfícies já autorizadas.
- Aceitação: com 2 motoboys fictícios em cargas distintas, paradas, caixa e sugestão conferem com EN20/E05; Pix não entra no caixa exibido.

### L09 · Uma visita, vários pedidos do mesmo destino/condomínio — P1 [PATRIMÔNIO]
- Superfície/contexto: montagem de rota e pendentes. Dois pedidos do mesmo condomínio (apartamentos distintos) em janela próxima viram duas paradas, ou duas rotas, quando são uma visita com múltiplas entregas.
- Evidência: E02 (pedido × visita × tentativa × rota), E03 (apartamentos distintos), EN17/EN19/EN25; Freeze p.8–9.
- Manifestação nativa: aviso contextual no card (“mesmo condomínio do #1042, outro apto — agrupar na mesma visita?”). Agrupar mantém pedidos, clientes e pagamentos separados; só a visita é única.
- Dados/contratos: ID de local/endereço e janela configurável. **[HIPÓTESE]** depende de o modelo visita↔pedidos suportar N:1; se hoje é 1:1, é evolução de contrato a registrar.
- Benefício: uma parada de portaria em vez de duas; menos km e espera.
- Riscos/silêncio: nunca fundir clientes/pedidos (EN01); silêncio se um já saiu, se os pagamentos são incompatíveis na mesma visita ou se agrupar estoura a idade do mais antigo (L01).
- Aceitação: dois pedidos fictícios no mesmo condomínio geram a sugestão; agrupados, a rota mostra uma visita com dois pedidos e dois pagamentos; recusar não repete o aviso para o par.

### L10 · Conferência de saída orientada por risco, não por lista fixa — P1 [PATRIMÔNIO]
- Superfície/contexto: conferência de saída. EN23 unifica o fluxo, mas peso igual para tudo faz confirmar no automático justamente onde o erro mora: bebida, troco, observação crítica, endereço só com referência.
- Evidência: EN23, EN20, E04; Freeze p.25.
- Manifestação nativa: dentro da conferência existente, os riscos daquela rota sobem com destaque (“2 Pix na entrega”, “troco para R$ 100 no #1042”, “1 endereço só com referência manual”, “entregar na portaria”) e o restante fica recolhido. Pré-marca só o que já tem evento real; nunca confirma pelo operador.
- Dados/contratos: bebidas/composição, pagamentos/troco, observações por escopo, qualidade do endereço. Sem contrato novo.
- Benefício: conferência mais curta e mais atenta onde importa; menos retorno por bebida esquecida ou troco errado.
- Riscos/silêncio: limitar aos riscos presentes de fato; rota simples mostra conferência mínima, sem etapas nem percentual artificial (EN23).
- Aceitação: rota fictícia com Pix na entrega, troco alto e endereço sem coordenada destaca exatamente esses três; rota sem riscos não exibe destaques.

---

## Financeiro e suprimento

### L11 · Reconciliação assistida do acerto com explicação de divergência — P0 [PATRIMÔNIO]
- Superfície/contexto: acerto do motoboy e fechamento de rota. E05 exige líquido destacado e bruto/adiantamentos acessíveis, mas divergindo o declarado do esperado, a causa é caçada manualmente entre rotas, visitas, adiantamentos, Pix e troco.
- Evidência: E05; ONE-004/ONE-005 do doc 02 (acerto do dia/registrado); Adendo p.1 (remuneração independente de cobrança adicional).
- Manifestação nativa: linha “Divergência de R$ X — ver explicação” no card de acerto existente, abrindo decomposição determinística esperado × declarado com hipóteses ordenadas **só com evidência vinculada por ID** (“1 Pix aguardando conferência”, “nova tentativa remunerada sem cobrança adicional”, “adiantamento às 20:14”, “troco não devolvido”), cada uma navegável ao pedido/rota. Sem evidência, diz “sem causa identificada nos registros”.
- Dados/contratos: eventos já exigidos (visitas/tentativas, adiantamentos, estados Pix, caixa EN20). Sem contrato novo.
- Benefício: acerto fechado em minutos, menos discussão e erro de lançamento.
- Riscos/silêncio: hipótese não é fato nem acusação; silêncio com divergência zero; registros incompletos são declarados, não explicados.
- Aceitação: seed fictício com 1 Pix pendente + 1 adiantamento + 1 nova tentativa remunerada lista exatamente essas causas com IDs e valores somando a divergência; removida uma causa, ela some da explicação.

### L12 · Previsão de troco da rota por sequência e denominações — P0 [PATRIMÔNIO]
- Superfície/contexto: conferência de saída e caixa, antes de sair. EN20 alerta insuficiência agregada, mas o próprio requisito reconhece que valor agregado não garante denominações: saldo suficiente pode não dar o troco da 2ª parada.
- Evidência: EN20 (exemplo inicial 5, venda 50, recebido 100, troco 50), EN23; Freeze p.10 e p.25.
- Manifestação nativa: simulação determinística parada a parada na conferência existente, com pagamentos em dinheiro e troco solicitado na ordem real: “na parada 3 faltam R$ 20 em notas de 10/20”, mais composição mínima sugerida do troco inicial a partir das denominações declaradas pelo operador. Reordenar recalcula na hora.
- Dados/contratos: ordem da rota, pagamento/troco por pedido, troco inicial; denominações da carteira como declaração simples do operador, sem contrato externo.
- Benefício: evita retorno à loja, atraso e constrangimento na porta.
- Riscos/silêncio: rotular “previsão com os pagamentos atuais” (pagamento pode mudar, V10/BM09); silêncio para Pix/cartão e quando o troco não foi informado.
- Aceitação: rota fictícia de 3 paradas reproduz o exemplo EN20 e aponta a parada exata da insuficiência por denominação; trocar uma parada para Pix remove o alerta sem tocar saldos históricos.

### L13 · Fila de conferência Pix priorizada por risco operacional — P0 [PATRIMÔNIO]
- Superfície/contexto: conferência Pix e Central de alertas. EN12/EN13/BM10 garantem identidade e ação contextual, mas não ordem de ataque: Pix de pedido prestes a sair vale mais que Pix antigo de pedido entregue.
- Evidência: EN12/EN13, BM10; Freeze p.4–7 (estados Pix, com a correção de legendas do R2), p.11 e p.27.
- Manifestação nativa: ordenar os Pix aguardando conferência na Central existente por regra transparente — rota saindo/em rua, idade da pendência, valor — mostrando o motivo (“sai em rota montada”, “aguardando há 42 min”). Possíveis correspondências por valor+horário só como candidatos para conferência humana, jamais confirmação automática.
- Dados/contratos: estados e eventos Pix existentes. Leitura de extrato/Finance/banco para sugerir correspondência seria contrato novo, fase 2; a priorização não depende disso.
- Benefício: destrava saída de rota e reduz cobrança duplicada e espera do cliente.
- Riscos/silêncio: cópia ≠ confirmação, candidato ≠ match; itens superados/cancelados somem (BM06), sem re-alerta em loop.
- Aceitação: seed com 4 Pix em estados distintos exibe ordem e motivos da regra; confirmar um pela ação contextual remove só ele de todas as projeções (EN13).

### L14 · Caixa do turno por camada de certeza — P1 [PATRIMÔNIO]
- Superfície/contexto: visão operacional durante o turno. No meio da noite ninguém sabe quanto já é dinheiro certo, quanto está em rota e quanto depende de conferência — e somar tudo cria falso verde financeiro.
- Evidência: BM01/BM05/BM09/BM10, E05 (declarado ≠ confirmado); Freeze p.26 e p.30.
- Manifestação nativa: bloco compacto com camadas separadas e nunca somadas num total enganoso: **confirmado** (Pix confirmado, dinheiro em caixa), **em rota** (a receber nas paradas ativas), **aguardando conferência** (Pix copiado/pendente), **declarado** (acerto sem confirmação bancária). Cada camada navega aos pedidos que a compõem.
- Dados/contratos: estados de pagamento e rotas existentes. Camada “confirmado bancário” só com contrato Finance/banco; sem ele, ela não existe e nada é promovido a confirmado.
- Benefício: decisão de troco, compra emergencial e fechamento com noção real de liquidez.
- Riscos/silêncio: Pix copiado fica em “aguardando”, jamais em “confirmado”; camada vazia some; valores reconciliáveis por ID.
- Aceitação: seed com Pix confirmado, Pix copiado, dinheiro em rota e acerto declarado distribui cada valor na camada certa, sem dupla contagem no total do turno.

### L15 · Fechamento de turno guiado por dependência — P1 [PATRIMÔNIO]
- Superfície/contexto: fim de turno e Central de alertas. Pix pendente, caixa aberto, acerto não declarado e rota não encerrada moram em lugares diferentes; fechar depende de memória.
- Evidência: EN26/E01-D01, E05, EN20; Freeze p.11 e p.27–29.
- Manifestação nativa: ação “Fechar turno” na Central existente abre sequência ordenada por dependência — rotas abertas → Pix aguardando → caixas/adiantamentos → acertos não declarados → divergências de estoque — cada passo navegando por ID e concluindo só pelo evento real. Resumo final separa confirmado, declarado e pendente.
- Dados/contratos: estados existentes. Sem contrato novo.
- Benefício: zero pendência esquecida para o dia seguinte; fechamento auditável.
- Riscos/silêncio: não bloquear por pendência menor; fechar com pendências assumidas explicitamente e registradas; leitura não resolve (EN26).
- Aceitação: seed com Pix pendente + acerto não declarado lista os dois na ordem certa; concluir o Pix remove só esse passo; o resumo mantém “declarado” separado de “confirmado”.

### L16 · Ruptura de estoque projetada pelo ritmo da noite — P1 [PATRIMÔNIO]
- Superfície/contexto: estoque/bebidas durante o turno. E04 garante reserva e baixa coerentes, mas é reativo: a falta aparece quando o pedido chega.
- Evidência: E04; ONE-065–ONE-067 do doc 02 (movimentação e baixa vinculadas ao pedido, reversão).
- Manifestação nativa: projeção determinística no card do item — saldo menos reservas ativas, dividido pelo ritmo de baixa das últimas horas: “Coca 2L acaba ~21:40 no ritmo atual (restam 6, 3 reservadas)”. Só entra na Central se a ruptura projetada cai dentro do turno.
- Dados/contratos: movimentações e reservas de E04. Sem contrato novo.
- Benefício: compra emergencial ou ajuste antes da falta; menos cancelamento.
- Riscos/silêncio: mostrar a base (“últimas 2h, 14 baixas”); silêncio com amostra pequena ou sem movimento recente; replay/cancelamento não infla o ritmo (E04).
- Aceitação: seed com ritmo constante projeta horário dentro da margem declarada; cancelar pedido reservado devolve saldo e empurra a projeção sem duplicar movimentação.

### L17 · Taxa cobrada × remuneração paga, com resíduo explicado — P1 [PATRIMÔNIO]
- Superfície/contexto: relatórios/acerto por período. Como as trilhas são independentes por desenho, ninguém enxerga o saldo da diferença por visita — onde a loja subsidia legitimamente e onde há vazamento silencioso.
- Evidência: E02/E05, Adendo p.1 (separação e anti-duplicação), EN29.
- Manifestação nativa: bloco em Estatísticas com decomposição por motivo legítimo conhecido (frete grátis, nova tentativa, urgência EN16, cancelamento) e resíduo “sem motivo registrado” navegável por ID. Leitura agregada dos mesmos eventos, sem nova fonte de verdade.
- Dados/contratos: taxa, remuneração por visita/tentativa e motivo de isenção quando existir; sem motivo registrado, o resíduo é o achado, não erro do relatório.
- Benefício: custo das políticas comerciais visível; duplicação financeira detectada.
- Riscos/silêncio: nunca presumir que taxa deveria igualar remuneração; mostrar cobertura dos dados (“82% das visitas com motivo”) e calar a conclusão sem registro suficiente.
- Aceitação: seed com frete grátis + nova tentativa remunerada + remuneração duplicada simulada coloca os dois primeiros nos motivos legítimos e só a duplicada no resíduo, com ID.

### L18 · Custo real por entrega e por rota, com componentes declarados — P2 [PATRIMÔNIO]
- Superfície/contexto: visão operacional, estatísticas e rota encerrada. Remuneração, distância e tempo ficam separados; custo por entrega é invisível.
- Evidência: EN15/EN16/EN29; Freeze p.26.
- Manifestação nativa: linha discreta “Custo logístico: R$ X (remuneração R$ A + deslocamento estimado R$ B)”. O deslocamento só existe se o proprietário declarar parâmetro R$/km nas configurações; sem parâmetro, mostra remuneração e km, sem converter.
- Dados/contratos: remuneração real e distância do provedor existente; parâmetro R$/km opcional é configuração nova do proprietário.
- Benefício: precificação de taxa e decisão de área com número real.
- Riscos/silêncio: estimativa rotulada, nunca misturada ao acerto; sem parâmetro, nenhum custo total aparece.
- Aceitação: sem parâmetro, nenhum valor de deslocamento; com parâmetro fictício, o total é a soma exibida e bate com a remuneração do acerto da mesma rota.

### L19 · Compra agrupada por fornecedor a partir do déficit projetado — P2 [HIPÓTESE]
- Superfície/contexto: compras/fornecedores fora do pico. Estoque, ritmo (L16) e histórico de compras vivem separados; a lista nasce de memória. Superfície citada no mandato, sem requisito detalhado no patrimônio.
- Evidência: contratos transversais do R2 (validar Loja, estoque, compras, equipe, relatórios e Mais sem ampliar escopo arbitrariamente); E04 como saldo confiável.
- Manifestação nativa: rascunho de lista na tela de compras existente, agrupado por fornecedor — item, saldo, consumo médio por turno, quantidade sugerida para N turnos configurável e último preço se existir. O operador edita e confirma; nada vai ao fornecedor automaticamente.
- Dados/contratos: **[HIPÓTESE]** confirmar no HML se compras guardam fornecedor por item e preço histórico; sem isso, a sugestão nasce de saldo+consumo e o agrupamento fica bloqueado até o contrato existir.
- Benefício: menos ruptura e menos compra emergencial cara ou duplicada.
- Riscos/silêncio: sugestão não é pedido; silêncio para item sem histórico; não sugerir perecível além da validade se validade não for dado existente.
- Aceitação: seed com 2 fornecedores e consumo conhecido agrupa corretamente e as quantidades seguem a fórmula exibida; item sem consumo não aparece.

### L20 · Anomalia financeira proporcional, explicada e sem acusação — P2 [PATRIMÔNIO]
- Superfície/contexto: relatórios/acerto, revisão pós-turno. Estorno, adiantamento, troco ou desconto fora do padrão passa despercebido até virar prejuízo acumulado.
- Evidência: EN20 (estornos/adiantamentos idempotentes), BM07 (diagnóstico sem falso verde), contratos transversais (não inventar confirmação financeira).
- Manifestação nativa: lista curta “Fora do padrão” em Estatísticas — evento, valor, comparação com o histórico do próprio estabelecimento (“adiantamentos costumam ser ≤ R$ 50; este foi R$ 180”) e link ao registro. Limiares do proprietário, linguagem neutra de revisão.
- Dados/contratos: histórico dos próprios eventos; baseline mínimo configurável. Sem contrato novo.
- Benefício: revisão focada em poucos itens relevantes, sem auditoria manual completa.
- Riscos/silêncio: sem baseline suficiente, silêncio total; anomalia nunca bloqueia acerto — é convite à revisão, não acusação.
- Aceitação: histórico estável + adiantamento 3× acima do limiar gera exatamente 1 item explicado; histórico abaixo do mínimo não gera nenhum.

---

## Relacionamento, comunicação e confiabilidade

### L21 · Saúde da sincronização explicada em linguagem humana — P0 [PATRIMÔNIO]
- Superfície/contexto: indicador global, configurações/diagnóstico e erros. E10 exige fila durável e confirmação real, mas o operador não distingue “seguro no aparelho, aguardando rede” de “perdido” — e duplica trabalho por insegurança.
- Evidência: E10, BM07, contratos transversais (offline/reconexão, reload, processo Android).
- Manifestação nativa: toque no indicador abre folha simples — “3 ações salvas neste aparelho · serão enviadas quando a conexão voltar · nada foi perdido” — listando cada ação em linguagem operacional (“conclusão da entrega #X, 20:41”) com estado individual. Jargão fica no diagnóstico avançado sob demanda (BM07).
- Dados/contratos: fila local com tipo, ID e timestamp. Sem contrato novo.
- Benefício: confiança no Local First, menos duplicação manual, suporte mais fácil.
- Riscos/silêncio: nunca declarar “enviado” sem confirmação real; não expor payload, telefone ou token; fila vazia e sincronizada faz o indicador sumir — silêncio é o estado saudável.
- Aceitação: offline fictício, concluir entrega gera item legível; reconectar confirma e limpa; matar e reabrir o app preserva a lista; nada vira “confirmado” sem ACK.

### L22 · Memória do endereço com confiança graduada e proveniência — P1 [PATRIMÔNIO]
- Superfície/contexto: card, detalhe (aba Cliente), conferência e seleção de destino. EN24/E03 exigem histórico e propagação, mas tratam toda observação como igual: referência confirmada em 12 entregas e palpite digitado uma vez têm o mesmo peso.
- Evidência: E03, EN24/E01-D04; Freeze p.16 e p.20–22.
- Manifestação nativa: selo discreto de confiança na linha de destino (“referência confirmada 8× · última há 6 dias”) e promoção da observação mais confiável ao card compacto; o resto sob progressive disclosure, no componente de relacionamento existente.
- Dados/contratos: entregas concluídas por endereço-ID, origem e timestamp da observação; campo de proveniência é dependência se ainda não existir.
- Benefício: menos releitura e erro de portaria/bloco; memória que se propaga sozinha aos próximos pedidos do destino.
- Riscos/silêncio: confiança decai com o tempo e zera após tentativa frustrada posterior no endereço; nunca vazar observação entre apartamentos (EN02); só fato operacional do endereço, sem inferir característica pessoal (LGPD).
- Aceitação: endereço fictício com 3+ entregas e referência exibe selo e promove a observação; tentativa frustrada posterior remove o selo; A→B→A nunca vaza observação.

### L23 · Contato proativo proporcional, sugerido ao operador — P1 [PATRIMÔNIO]
- Superfície/contexto: central de mensagens por pedido e Central de alertas. BM01/BM08 cobrem mensagem por evento, mas não o silêncio significativo: saiu, cliente não confirmou disponibilidade, endereço com risco (L04), Pix na entrega não copiado.
- Evidência: BM01/BM05/BM08/BM10; Freeze p.3, p.27 e p.30.
- Manifestação nativa: item acionável na Central existente — “Pedido #X saiu há 12 min e o cliente ainda não confirmou — sugerir contato?” — com prévia e botões Enviar (pelo emissor vigente, sob coordenação de mensageria) ou Dispensar. O Ligeiro sugere; quem envia é o fluxo BM.
- Dados/contratos: estados BM05, eventos de rota, opt-in e última interação; templates sob o Guardian de mensageria.
- Benefício: menos tentativa frustrada e ansiedade do cliente, sem spam.
- Riscos/silêncio: silêncio se já respondeu, se há opt-out ou se a confirmação inicial BM01 está pendente; no máximo 1 sugestão por pedido por janela; nunca enviar sem aprovação do operador; supressão de teste BM12 intacta no HML.
- Aceitação: com relógio simulado, a sugestão aparece só quando os critérios combinam; dispensar não repete na janela; nenhum disparo sem clique; pedido de teste não dispara.

### L24 · Diagnóstico guiado de divergência Site × Entregas — P1 [PATRIMÔNIO]
- Superfície/contexto: detalhe do pedido e Central de alertas. Divergindo status, pagamento ou endereço entre Site e Entregas, o operador vê dois estados e nenhuma explicação; BM02 define autoridade, mas não há superfície do “o que cada lado sabe e qual evento falta”.
- Evidência: E08, EN04, BM02, BM09/BM10; Freeze p.17–19.
- Manifestação nativa: bloco discreto “Divergência detectada” no detalhe, com linha do tempo comparada (evento, origem, horário) e ação segura por regra (“pagamento confirmado no Site às 20:32 ainda não refletiu aqui — aguardar sincronização / registrar conferência manual autorizada”). Sem corrigir sozinho o que exige autoridade externa.
- Dados/contratos: **contrato novo de leitura** de eventos do Site por pedido-ID (origem, tipo, timestamp, versão), somente leitura, sem emissor novo.
- Benefício: fim do achismo entre sistemas, menos cobrança duplicada, trilha auditável.
- Riscos/silêncio: silêncio na convergência; nunca sobrescrever estado financeiro sem autoridade (BM09); dados pessoais só os necessários ao diagnóstico.
- Aceitação: divergência fictícia injetada gera bloco com timeline e ação; convergência posterior remove o bloco e registra no histórico; nenhuma ação do bloco altera o Site.

### L25 · Estado vazio/erro que diagnostica a causa e mostra o próximo fato — P1 [PATRIMÔNIO]
- Superfície/contexto: Home, listas, busca, relatórios e notificações. EN05/EN26 distinguem vazio, filtro, erro e carregamento, mas o operador ainda adivinha a causa — e o vazio honesto é morto, sem próximo passo.
- Evidência: EN05, EN26, EN29/V05; Freeze p.11 e p.26–28.
- Manifestação nativa: o estado existente ganha causa provável determinística com ação única (“Nenhum pedido neste filtro — limpar filtro”, “Última sincronização há 25 min — verificar conexão”) e, no vazio operacional, o próximo fato conhecido (“próximo agendado às 19:30”, “Rota 2 retornando”) com uma ação preparatória quando fizer sentido. Um componente, zero tela nova.
- Dados/contratos: filtro ativo, última sincronização, permissão, agendamentos e estados de rota. Sem contrato novo.
- Benefício: menos “sumiu pedido” que era filtro, menos tela morta e chamado de suporte.
- Riscos/silêncio: nunca afirmar causa sem evidência — se não sabe, diz que não sabe e oferece atualizar; não vazar contagem fora da permissão; vazio não vira painel de estatísticas.
- Aceitação: filtro ativo, sync atrasada, dia sem pedidos e vazio com agendado futuro exibem causas, ações e próximo fato distintos e corretos; limpar filtro restaura sem reload manual.

### L26 · Formulário que detecta o erro de campo antes de salvar — P2 [PATRIMÔNIO]
- Superfície/contexto: cadastro de entrega e endereço reutilizável. EN28 reorganiza o formulário, mas o erro previsível continua: referência de portaria no complemento, telefone incompleto, condomínio sem bloco. O erro só aparece na rua.
- Evidência: EN25, EN28, V02/V03; Freeze p.24.
- Manifestação nativa: validação contextual inline com correção em um toque (“isso parece uma referência — mover para Referência?”), por regras locais e tipo de local selecionado. Sugere, não impõe nem bloqueia salvamento legítimo.
- Dados/contratos: tipo de destino vindo da busca EN19. Sem contrato novo.
- Benefício: cadastro certo na origem alimenta L04 e L22; menos edição posterior.
- Riscos/silêncio: silêncio com padrão fraco; nunca apagar texto do operador; sugestão recusada não reaparece no mesmo cadastro; rascunho persistente preservado.
- Aceitação: “portaria azul” no complemento gera sugestão de mover; aceitar move sem perder texto; recusar salva como está; teclado não encobre o CTA (V02).

### L27 · Saúde do link de rastreamento e proteção proporcional — P2 [PATRIMÔNIO]
- Superfície/contexto: acompanhamento do cliente, detalhe e alertas. E07 define link por pedido, revogação e expiração, mas o operador não enxerga a saúde do link e o cliente pode ver mais do que precisa.
- Evidência: E07, BM08, contratos transversais (opt-in e tracking seguro, não expor tokens).
- Manifestação nativa: linha discreta no detalhe (“link ativo · cliente abriu há 5 min · expira ao concluir”) e, só em anomalia agregada de aberturas, sugestão de revogar e gerar novo — decisão do operador. Para o cliente, só o necessário à entrega atual.
- Dados/contratos: aberturas agregadas por link, sem IP exposto; agregação no servidor é dependência se os eventos ainda não existirem assim.
- Benefício: menos “cadê meu pedido”, link vazado contido sem paranoia, privacidade preservada.
- Riscos/silêncio: nunca exibir IP, localização do cliente ou token; abertura do operador não consome nem conta como cliente (E07); fluxo normal é silêncio total.
- Aceitação: abertura fictícia do cliente reflete no detalhe; abertura do operador não altera o estado; anomalia simulada sugere revogação sem executá-la; concluída a entrega, o link expira e a UI confirma.

### L28 · Envelope de contexto Bão ↔ Ligeiro sem autoridade paralela — P2 [PATRIMÔNIO]
- Superfície/contexto: pedido vindo do Site, card e detalhe; retorno de eventos ao Bão. E08 prevê a integração, mas sem formato: o que o Bão combinou com o cliente pode não chegar ao operador, e o evento operacional pode não voltar para o Bão parar de prometer errado.
- Evidência: E08, BM01/BM08 (comunicação por evento real).
- Manifestação nativa: linha “Combinado com o cliente” no card de origem Site, com até 3 fatos estruturados e validade (“sem cebola · entregar na portaria · janela 20h–20h30”); no sentido inverso, eventos reais alimentam o contexto do Bão. Ligeiro não fala com o cliente; Bão não decide operação.
- Dados/contratos: **contrato novo** pequeno e determinístico (pedido-ID, fatos tipados, origem, expiração, versão), sem texto livre irrestrito.
- Benefício: promessa e operação alinhadas; cliente não repete o combinado; menos contato de correção.
- Riscos/silêncio: fato expirado ou contradito por evento real some da UI; sem dado sensível nem conversa inteira (minimização); sem envelope, silêncio — nunca inferir combinado.
- Aceitação: pedido fictício do Site com envelope exibe os fatos no card; tentativa frustrada invalida a janela e o Bão enxerga o novo estado; envelope expirado não é exibido.

---

## Regras transversais de fala e silêncio

1. O Ligeiro aparece **dentro** de card, conferência, Central, detalhe, acerto e estado vazio existentes. Chat novo não é a resposta para nenhum L acima.
2. Fala só com evidência vinculada por ID e ação útil disponível; uma frase, um motivo, uma ação. Sem evidência, declara a ausência — nunca inventa distância, ETA, confirmação financeira, entrega de mensagem ou causa.
3. Silêncio é o estado saudável: fluxo normal, camada vazia, fila sincronizada e endereço limpo não geram sinal.
4. Dispensar uma vez cala na janela/rota/cadastro correspondente; leitura nunca resolve pendência (EN26); sugestão nunca executa sozinha o que exige autoridade (envio, cobrança, fusão, revogação, confirmação).
5. Dinheiro sempre em trilhas separadas: taxa do cliente × remuneração do motoboy, cópia × confirmação de Pix, declarado × confirmado bancário. Nenhum total soma camadas de certeza distintas.
6. Pessoa nunca vira rótulo: risco é da parada, anomalia é do evento, confiança é do endereço. Minimização de dados em toda manifestação (LGPD).
7. Determinístico por padrão. IA generativa não é pré-requisito de nenhum P0/P1; papel futuro estreito e opcional (resumir histórico de relacionamento, interpretar texto livre de importação) sempre com números e decisões vindos de regra e evento, nunca do modelo.

## Prioridades e dependências

- **P0 — protegem integridade e evitam perda silenciosa, sem contrato novo:** L01 (órfão/estagnado), L02 (triagem de importações), L03 (nova tentativa guiada), L04 (risco antes da saída), L11 (acerto explicado), L12 (troco por denominação), L13 (fila Pix por risco), L21 (saúde da sincronização).
- **P1 — eficiência e confiança sobre dados já previstos:** L05, L06, L07, L08, L09, L10, L14, L15, L16, L17, L22, L23, L24, L25.
- **P2 — dependem de parâmetro, baseline ou contrato:** L18 (parâmetro R$/km do proprietário), L19 (confirmar contrato de compras/fornecedores no HML), L20 (baseline histórico), L26, L27, L28 (envelope Bão↔Ligeiro entre executores).
- **Contratos a validar/criar, explicitamente:** flags de qualidade do parser (L02), visita N:1 (L09), leitura de eventos do Site (L24), envelope de contexto (L28), proveniência de observação (L22) e agregação de aberturas do link (L27) se ainda não existirem; Finance/banco apenas para promover “confirmado bancário” em L13/L14 — sem ele, nada é promovido.
- **Fora de escopo deliberado:** localização em tempo real do motoboy, previsão estatística de demanda, ETA calculado por modelo e confirmação automática de Pix por correspondência — exigiriam contrato, custo ou autoridade novos e violariam o “não inventar” do R2 sem decisão soberana prévia.

## Capacidades existentes pouco aproveitadas

Timestamps de transição (idade e estagnação, L01) · composição estruturada (preparação e estoque, L07/L16) · coordenadas e provedor de distância (custo marginal, L05) · caixa derivado de movimentos (troco e balanceamento, L12/L08) · estados Pix distintos (fila e camadas de certeza, L13/L14) · histórico por ID com escopo (confiança do endereço, L22) · fila durável Local First (saúde explicada, L21) · Central de alertas com navegação por ID (fechamento e contato sugerido, L15/L23) · identidade de origem consistente (triagem, L02).

## Limitações explícitas e validação pendente

Nenhuma superfície viva foi acessada: proteção Vercel ativa às 11:58 de 22/12 e allowlist interna conhecida de 21/12 bloquearam o HML, e nenhuma proteção foi contornada. Compras, fornecedores, configurações, diagnósticos e importações foram investigados só pelo patrimônio — são as superfícies com menos requisito detalhado e as primeiras a conferir ao vivo. Valores, nomes e estados das pranchas são ilustrativos e as referências visuais não têm aprovação individual comprovada; a divergência interna da página 14 do Freeze (checklist compacto × pílula “Detalhada”) segue registrada do Adendo e não afeta nenhum L acima. Quando o Guardian ONE liberar o HML (autorização Vercel de volta ao Entregas, conta fictícia na allowlist e credenciais do cliente HML pelo cofre), a validação sugerida é: confirmar quais dados/contratos de cada L já existem na candidata, marcar o que já estiver implementado pelos executores como existente (sem reabrir como descoberta), e só então transformar os P0 restantes em cenários de homologação com dados fictícios.

ZERO FALSE GREEN. ZERO KNOWLEDGE LOSS. DISCOVER — NEVER DUPLICATE.
