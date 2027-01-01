# Guardian R18 — Entregas (29/12/2026, horários em UTC)

## Autorização do dono
Publicar a correção só na homologação do Entregas, com os gates do GitHub aprovados e sem homologação do Muse em andamento. Sem produção.

## Condições conferidas antes de publicar
- Gates do GitHub no commit `6d2aae6a5fea`: todos aprovados (`build-hml` pulado por desenho).
- Muse: nenhuma chamada ao servidor da homologação do Entregas nas 4 h anteriores (log de execução). Uso só dentro do aparelho não apareceria nesse log.

## O que esta candidata muda
- Retirada/balcão com Pix antecipado: a tela mostra o motivo do bloqueio e desativa a conclusão.
- Só na homologação: saída, falha, retorno e conclusão da conta de teste chegam ao Site sem o botão manual.

## BOT / agendador de produção (configuração preservada, só leitura)
- Chamadas a `POST /api/integration/worker` em produção, todas `ok: true`: 28/12 23:49; 29/12 00:05 e 00:20 (antes da mudança, de 15 em 15 min); depois da mudança (~00:25): 01:00 e 02:00.
- Isso comprova o **agendamento** fora do horário da loja (de hora em hora). A janela de 15 min (quinta a domingo, 18h–24h de Brasília) ainda não foi observada depois da mudança.
- Isso **não** comprova as retentativas: a produção roda a `main`, sem a PR #33. Retentativa em produção não está ativa, e o BOT de produção não foi alterado.

## Itens antigos ainda sem conclusão (conferidos em 29/12)
Com código e teste na PR (fora desta lista): recebimento posterior por cliente, composição por lanche do Site, correções B762/B763, ações em lote para adicionar pedidos à rota, seletor de produtos por categoria, central de notificações (NT07–NT11).

| Item | Situação | O que falta |
|---|---|---|
| L23 contato sugerido | Não implementado | Contrato com o BOT: o Entregas não recebe a resposta nem o "não quero mensagens" do cliente |
| L09 mesma visita | Só o aviso | Agrupar muda a remuneração por parada: decisão do dono |
| DS20 confirmar entrega iFood | Parcial | Digitar o código não confirma no iFood; exige integração com o iFood |
| DS23 cancelar pedido manual | Parcial | A operação "Cancelar" manual não existe; é regra de negócio a definir |
| DS60, DS61, DS65 | O comportamento existe (tela do pedido, 29/12: pedido original e nova entrega separados; faixa de homologação com versão e compilação) | Confronto com o desenho: as imagens não estão no repositório |
| V31, V31B Nova entrega | Marcadas como parciais no caderno de 23/12 | Não reconferidas contra o desenho nesta rodada |
| DS08 teclado e fonte | Conferido em navegador (26/12) | Aparelho Android físico |
| Entradas exatas do Muse (R13-II §01) | Aberto | Não recebidas |
| Homologação hospedada D01–D05 e Pix; homologação física do APK | Pendente | Muse e dono |

## Certificação em laboratório das duas versões publicadas (29/12, ~02:30–03:40)

Entregas `526845419f5f` × Site `0769ba27d9d5`, compilações locais, emuladores, dados fictícios, telas reais no navegador. Nenhuma mensagem real; produção intocada.

| Jornada | Resultado |
|---|---|
| Comunicação automática | Saída, falha, retorno e conclusão chegaram ao Site sem o botão manual |
| D01 sem taxa | Falha → cliente pede → loja confirma → reinsere em rota nova → cliente vê "Saiu para entrega" → entregue, total R$ 29,00 |
| D02 com taxa | Proposta R$ 5,00 → aceite → pedido segue R$ 29,00 e a taxa fica à parte → recebimento registrado uma vez, em dinheiro |
| D02 recusa | Cliente vê "A loja não conseguiu confirmar", com "Falar com a loja" e "Pedir de novo" |
| D02 × D04 | Loja encerra com a tela do cliente aberta → aceite recusado (404), sem cobrança; pedido não aparece como cancelado |
| D05 link | O mesmo link reabre várias vezes; revogado, mostra "Este link foi desativado"; os outros links seguem valendo |
| Pix antecipado | Saída bloqueada com aviso; confirmado, sai; confirmar de novo não duplica |
| Pix na entrega | Sai com cobrança pendente |
| Troca do momento do Pix | Nos dois sentidos; recusada depois da saída e depois do pagamento confirmado |

Limites: o aceite pelo botão do Google e o aparelho Android físico não são exercitados no laboratório.

Para quem for homologar:
- "Reinserir na rota selecionada" só lista rotas abertas reais, diferentes da atual; as rotas fictícias dos cenários não entram. Crie a rota a partir de um pedido novo.
- A taxa aceita é registrada no detalhe do pedido, em "Registrar recebimento", depois da entrega.
- O valor do momento do Pix no contrato é `antecipado` ou `entrega`.

Observação para o Site (não altera o Entregas): depois que a loja encerra o retorno, o link mostra só "A entrega precisa de atenção", sem o botão "Falar com a loja".

## APK desta candidata
- Compilação 766 (`main.yml`, execução 52433811704), commit `526845419f5f28da0d6eb4e81021d187f9c809dc`, concluída com sucesso.
- Perfil: servidor `https://dfl-entregas.vercel.app`, Epoch1 ligado, Pix em dinheiro do Site ligado. **Usa dados de produção nos testes físicos.**
- Assinatura estável conferida no registro da compilação: SHA-256 `23EC9C8D…6130CFB`.
- Artefato: `DFL-Entregas-766-526845419f5f…` (id 18106909882). Substitui a 765.

Correção (29/12): V41, V43–V46, V66 e V71 constam no caderno como implementados e conferidos em tela de 390 px em 25/12; não são pendência de implementação (aguardam certificação independente).

## Reconferência (29/12, 03:27 UTC)
- Publicadas: Entregas `526845419f5f` (`/api/system/release`) e Site `0769ba27d9d5` (`/api/health`): o mesmo par certificado acima.
- O Site corrigiu no ramo (`39c8ad07`) o botão "Falar com a loja" depois do encerramento; **ainda não publicado** na HML do Site e não certificado aqui.
- Digest do pacote (zip) do APK 766, segundo o registro da compilação: `760c570ef434ee6cd9df6389a4947c75e5dd95b90dd7e965e24ff9e1a56342cd`. O arquivo não foi baixado nem inspecionado por esta sessão (servidor de download fora da rede liberada).

## Reconciliação das pendências com os desenhos e as determinações (29/12, ~11:00)
Vale esta tabela sobre a lista de "itens antigos" acima. Os desenhos de DS e V não estão como imagem no repositório; a conferência é com o texto registrado no caderno e no mandato.

| Item | Situação | Base | O que resta |
|---|---|---|---|
| V31, V31B | Implementados, aguardando certificação | Aprovação do dono de 24/12: "Formulário" do E01 substitui as pranchas coloridas; o "parcial" de 23/12 ficou vencido | Decidir: campo próprio de complemento/referência (hoje junto das observações) |
| DS20 | Implementado; completado em 29/12 (selo do iFood e casas do código) | Caderno, lote 2 | Validar o código no iFood exige integração (o desenho não exige: "digitar não significa validado"). Mudança **fora** da 526845419f5f e do APK 766 |
| DS60 | Implementado, aguardando certificação | Linha do tempo por tentativa e atalho de comunicações | Certificação independente |
| DS61 | Implementado, aguardando certificação | Pedido original, nova tentativa e motoboy separados | Certificação independente |
| DS65 | Implementado, aguardando certificação | Faixa, revisão, compilação e dados fictícios | Certificação independente |
| DS23 | Parcial | Editar, realocar, mensagens, compartilhar e histórico existem | "Cancelar pedido" está no desenho, mas não há regra: estoque, dinheiro, motoboy, Site. Decisão do dono |
| L09 | Parcial: sugestão "mesmo prédio, outra unidade" | Regra permanente: não alterar sozinho a remuneração em agrupamentos | Juntar numa visita muda o pagamento por parada física. Decisão do dono |
| L23 | Não implementado | O próprio desenho exige silêncio se o cliente respondeu ou pediu para não receber | Contrato com o BOT (o Entregas não recebe resposta nem recusa) |

## APK 766 conferido (29/12, ~11:00)
- Pacote: SHA-256 `760c570ef434ee6cd9df6389a4947c75e5dd95b90dd7e965e24ff9e1a56342cd`, igual ao registrado pelo GitHub.
- Arquivo APK: SHA-256 `fd5a657ecd38e8e28dac3a8b2d364aa80389c459b5484373c3808fa8b50e7c61`.
- `apksigner verify`: válido (v1 e v2), um signatário, certificado SHA-256 `23ec9c8d4d153ab0f5d99da3e36519a51bd1d3f116357cfcee2c7f0826130cfb` (chave de depuração estável; o app está marcado como depurável).
- `com.dfl.entregas`, versionCode 766, versionName 1.0, Android mínimo 22, alvo 34.
- Contém a revisão `526845419f5f` e aponta para `https://dfl-entregas.vercel.app`: **usa dados de produção**.

## Candidata nova do Site publicada (29/12, 11:03)
- Par atual nas homologações: Entregas `526845419f5f` × Site `fa3608b67457` (os dois conferidos nos endereços de versão).
- O que muda no Site desde a `0769ba27` (fora documentos): só a tela do link depois do retorno encerrado (`PublicRedelivery`) e a liberação de cache da homologação (`hmlEgress`). O contrato com o Entregas não muda.
- Conferido aqui: a diferença entre as versões e o teste do Site `test-site-hold-bilateral.cjs` (aprovado). Não repeti a jornada em laboratório; as certificações anteriores foram feitas com a `0769ba27`.
- Segundo o executor do Site, o dono autorizou no chat dele entregar o par ao Muse. Enquanto a homologação durar, a HML do Entregas não muda.

## Próxima candidata consolidada (29/12/2026, no ramo, não publicada)

| Item | Estado no código | Falta certificar |
| --- | --- | --- |
| DS23 cancelamento | Implementado, com teste de comportamento. Pedido do Site segue cancelado no Site | Homologação hospedada e aparelho |
| L09 mesma visita | Implementado, com desfazer; parada e remuneração inalteradas | Idem; botão na rota sem captura de tela |
| V31/V31B complemento e referência | Implementado em cadastro, edição, cartão, ficha e mensagem ao motoboy | Idem; V31B não tem critério nominal acessível |
| DS20 código iFood | Implementado | Idem |
| L23 BOT | Recebimento preparado e desligado (`docs/DFL-ONE-DEPENDENCIAS-BOT.md`) | BOT enviar os fatos; ativação só com autorização |
| Reinserção em rota (HOLD do parecer em par) | Causa reproduzida e corrigida: comparação do retorno dependia da ordem dos campos | Repetir a jornada na homologação |

Parciais informadas pelo parecer: D01–D05 individual e Pix bilateral completo. 524 suítes e tipos sem erro. HML e APK só depois do novo mandato.

## Controle de convergência terminal (29/12) — matriz dos mandatos
Situação: **feito** (no ramo, com teste), **parcial**, **não feito**, **aguarda dono**. A HML segue em `526845419f5f` e não foi trocada.

| Mandato | Situação | Evidência | O que falta |
|---|---|---|---|
| R18 P0-01 (produção) | parcial | correção no ramo | parecer de diff mínimo para a `main`; sem merge |
| R18 P0-02 retorno | feito | `e4e98801`, teste de concorrência | repetir a jornada na HML |
| R18 P0-03 D01–D05 bilateral | parcial | laboratório no par `526845419f5f` × `0769ba27` | par hospedado com os SHAs novos |
| A01 normalização | parcial | normalização de bairros nos relatórios | tela para revisar os casos ambíguos |
| A02 abertura e movimento | não feito nesta rodada | medição de 25/12 (ver acima) | medir candidata × HML, a frio e a quente; aparelho físico |
| A03 identidade de clientes e Início | parcial | V01–V03 no app; emulador e laboratório | demais telas na auditoria visual |
| A03.1 jornada guiada | feito para unificação | `DuplicateGuide.tsx`; capturas v02–v05 | V04–V06 aguardam aprovação visual |
| A03.2 contexto relacional | parcial | unificação e central | Fornecedores, Produtos, Estoque, Compras, Despesas, Equipe, Pedidos, Rotas, Acertos; V07 aguarda aprovação |
| A03.3 / Constituição Q01–Q12 | parcial | `test-one-quality-gates.cjs`, inventário `quality-coverage.json`, AGENTS.md | Q02 sem comparação automática de imagem; Q07 sem gate; 33 telas sem certificação visual |
| Identidade em PDF e mensagens | parcial | relatórios em PDF e mensagem do acerto | demais mensagens |
| DS23, L09, V31, L23 | feito / preparo (L23) | commits de 29/12 | L23 depende do BOT |

Perfis de APK: **766** (`526845419f5f`) usa o servidor e os dados de **produção**. Não há APK do perfil isolado de homologação nem APK da candidata nova.

### R19 — adoção transversal e evolução sistêmica (29/12)
| Item | Situação | Evidência |
|---|---|---|
| `EntityOperationalMemory` (cliente, motoboy, rota) | refeito | usa `PremiumCard`, `PremiumSectionHeader` e `PremiumFacts`; mesmas informações |
| Letra abaixo de 11px (cerca de 1.100 usos) | eliminada em todo o app | teto do gate em 0 |
| Peso `font-black` | sem mudança visual necessária: a configuração o limita a 600 | gate Q01 |
| Rotas sem certificação | varredura no laboratório (abre, fotografa, mede) | `sweep-<largura>.json`; não é comparação com desenho |
| Experiência relacional em fornecedores, produtos, compras, despesas, pedidos, relatórios | parcial | falta compor o contexto relacional em cada uma |

### R19 — convergência controlada: topo das telas
| Item | Situação | Evidência |
|---|---|---|
| Cabeçalho com voltar (ficha do cliente, do pedido, do entregador e da rota; nova e editar entrega; nova e editar rota; despesa; janelas de desempenho) | convergido em `PageHeader` | ações e destino do voltar preservados; gate Q01 reprova cabeçalho próprio |
| Exceção mantida | janela "Possível cadastro existente" (Novo cliente) | é diálogo de decisão, fecha com X, não tem voltar |
| Formulários, confirmações e contexto relacional de fornecedores, produtos, compras e despesas | parcial | falta reconciliar composição; não há certificação visual |

### A02 — abertura medida (29/12)
Export estático local, emuladores, CPU 4× mais lenta, 15 execuções por caso, mesma massa. Mede só a tela inicial no navegador; não mede o aparelho Android nem a abertura animada nativa.

| Caso (mediana) | Homologação 526845419f5f | Candidata 82b0ee76 |
|---|---|---|
| 1ª abertura | 2536 ms (2118–3097) | 2336 ms (1856–2818) |
| 2ª abertura | 721 ms (620–909) | 704 ms (601–832) |
| Primeiro carregamento de `/` | 587 kB | 592 kB |

Sem regressão nesta medição; as faixas se sobrepõem, então não se afirma ganho.
| Telas de Mais, Admin do Site, confirmação iFood e Caixa de Entrada | convergido em `PageHeader` | capturas a 320 px das telas abertas no laboratório local; a confirmação iFood e a Caixa de Entrada não entram nesse conjunto de capturas |

Varredura R19 no GitHub (82b0ee76): 33 telas sem certificação visual, 0 com transbordamento ou letra abaixo de 11 px em 320 e 412 px. Isso não é comparação com desenho; essas telas continuam sem certificação visual.
