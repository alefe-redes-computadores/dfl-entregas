# Candidata cumulativa de 26/12/2026 — matriz e roteiro de homologação

PR #33, branch `claude/epic-fermat-is4y8s`. Homologada anterior: `957c295d` (**NÃO HOMOLOGADO**). B759 permanece congelada. Nada foi publicado na HML nem virou APK desde então. Os achados F01–F04 e demais do parecer estão em `ONE-ENTREGAS-R13-MATRIZ-20261226.md`.

Separação obrigatória: **correção interna** e **certificação automatizada** são do executor; **homologação independente** é do Muse e do proprietário. Resultado Web não vale para Android nem para Epoch1/FIN01.

## Escopo desta candidata

| Frente | Estado | Implementação | Testes |
|---|---|---|---|
| PG01–PG10 pagamento e logística por pedido | implementado | `lib/payment-evidence.ts`, fluxo de entrega | `test-one-platform-paid.cjs`, `test-one-payment-evidence.cjs` |
| Territorial (bairros) | implementado | `lib/operation/neighborhood-intelligence.ts` | `test-one-territory.cjs` |
| RI02–RI08 relatório executivo e PDF | implementado | `lib/reports/executive.ts`, `ExecutiveReportCard` | `test-one-report-analytics.cjs` |
| RI09 gráficos (GOLD 162–163) | implementado | `components/charts/` | idem |
| RI14 saúde dos serviços (GOLD 164) | implementado | `LiveHealth.tsx`, `healthCoverage` | `test-one-territory.cjs`, `test-live-health-gold.cjs` |
| RI15 voltar sem perder contexto | implementado nos caminhos de Relatórios, Compras, Despesas, Retornos e Confirmações | `lib/native/navigation.ts` | suíte |
| RT01–RT06 organização e sequência | implementado | `components/routes/`, `useRouteOrganizer` | `test-one-route-strategies.cjs` |
| GOLD 189–190 Minha Loja e Mais | implementado | `app/loja`, `app/mais` | suíte e laboratório |
| D01, D02, D04, D05 retentativas | implementado; chaves de pedido do cliente e link reutilizável desligadas | `lib/operation/redelivery-*.ts` | `test-redelivery-*.cjs` |
| D03 mensagens automáticas | implementado e testado com envio simulado; **desligado e não publicado** | Site: ramo `claude/epic-fermat-is4y8s` (commit `5b4d5ba9`), `docs/integration/redelivery-bot/` | `lab-site-redelivery-bot.cjs` (12 cenários) |

## Certificação automatizada (26/12/2026)
- Código certificado: `08e546057a8749bf16737df29f4b1775c5201fd8`. No GitHub: emulador do Firestore, busca e regressões, laboratório de telas (320, 360, 390, 412 e 430 px), build estático e proteção do Centro de Acompanhamento aprovados. Laboratório de telas local no mesmo código: aprovado nas 5 larguras.
- **APK 761** (execução 51999457432, desse mesmo commit): perfil igual ao da B759 (Epoch1 e FIN01 ligados, origem `https://dfl-entregas.vercel.app`), certificado de assinatura estável `23:EC:9C:…:0C:FB` conferido na compilação, identificador `com.dfl.entregas`, versão acima da 759. Artefato `DFL-Entregas-761-08e54605…` (zip `sha256:2ac76d028f84457824c62936cb336c9f59d1c862650e87ffeefce2e0480059c0`), disponível até 09/01/2027.
- **HML ainda não atualizada:** a Vercel recusou pelo limite diário de publicações. A HML serve `f06c706e` (código do `78b0d805`), **sem as duas correções de retorno**. Publicar o commit `9b17aa41` (código igual ao do APK 761) quando o limite liberar. Até lá, homologar os retornos só no APK.
- O APK não foi baixado nem instalado por esta sessão: instalação por cima, dados e sessão preservados são itens da homologação física.
- A candidata fica preservada durante a homologação.

## APK 762 — candidata vigente (26/12/2026)
- Origem: `520124e9fabff905b4addd60caf72e63c700d21a` (execução 52006890785). Antes de gerar: laboratório local completo, suíte pré-APK, tipos e verificação automática no GitHub aprovados nesse código.
- Artefato `DFL-Entregas-762-520124e9…` (ID 17935206430), zip `sha256:7d8a8bfd15db6d24d874faa7bb666827086b4ba614cb6e5814f72f100f3976ac`, disponível até 09/01/2027. A soma do arquivo `.apk` isolado não foi calculada (o download é bloqueado nesta sessão).
- Na compilação: versão 762, certificado `23:EC:9C:…:0C:FB` (o mesmo), Epoch1 e FIN01 ligados, origem `https://dfl-entregas.vercel.app`, perfil conferido no artefato final. Identificador `com.dfl.entregas`.
- Diferença para o 761: texto sugerido ao operador na nova tentativa de pedido do Site; o restante é documentação. O 761 fica preservado como referência.
- Publicação na HML: pedida com o commit deste registro (código igual ao de `520124e9`, só documentação depois). Conferir a versão servida antes de homologar.
- **HML × Android: equivalência ainda não demonstrada.** A HML segue em código anterior pelo limite da Vercel.
- Não instalado por esta sessão: instalação por cima, dados e sessão são itens da homologação física.

## Correções antes do APK (26/12/2026)
- **Confirmação antes do servidor:** decisão, aceite, encerramento, devolução e reinserção de retorno só aparecem como feitos depois da resposta do servidor; enquanto isso a tela diz que está aguardando. Sem conexão, nada é registrado.
- **Mensagem após recusa da loja:** não volta a oferecer nova tentativa; rascunho antigo não sobrevive à decisão nova.
- Ensaio pelas telas do app, em duas janelas de navegador do tamanho de celular (360 px) com dados de emulador: recusa persistida e não sobrescrita pelo aparelho sem comunicação; aviso “atualizado em outro aparelho” na repetição.
- **Robô de mensagens:** o contrato foi conferido com o código do Site (recusa, confirmação grátis, taxa; repetição igual; versão antiga barrada). Os textos aprovados, o aceite dos eventos e o laboratório de envio simulado foram preparados no repositório do Site; nada foi publicado no robô nem ligado. O robô registra aceite do provedor, não entrega nem leitura. O texto sugerido ao operador, em pedido do Site, usa os mesmos textos.
- Desistência do cliente é registrada por “Encerrar sem entregar”, com o motivo.

## Limites declarados
- Entrega e leitura de mensagens a clientes não são medidas (dependem do BOT).
- Retorno ao Site da taxa recebida: implementado dos dois lados e conferido cruzando o código dos dois repositórios (só com recibo, valor igual ao aceito, repetição sem efeito). Não foi exercitado com os dois servidores no ar.
- Dois aparelhos: só o caso recusar × confirmar sem conexão foi ensaiado (acima). Não houve dois celulares físicos, Android nem as demais combinações (taxa, aceite, encerramento).
- Entradas exatas do parecer do Muse não estão disponíveis; a reprodução usa formatos equivalentes.
- Desempenho e comportamento Android precisam ser medidos no aparelho.

## Roteiro de homologação (Muse)
Só com cenários de teste; nenhuma mensagem real.

1. **Importação:** lote misto (iFood, Keeta, 99Food, Loja). Contar entradas e rascunhos; trocar a origem e conferir número e texto; “pago” sem forma deve virar “Pago pela plataforma”, sem troco nem cobrança.
2. **Logística por pedido:** trocar quem entrega (inclusive pedido concluído) e conferir que origem e pagamento não mudam e que rotas, acertos e relatórios acompanham.
3. **Bairros:** cadastrar “Jd. Quebec”, “Jardim Quebec” e “Quebec” (um só nos relatórios); “Jardim” sozinho deve pedir complemento; dois bairros parecidos não podem ser unidos.
4. **Rota:** três paradas, uma perto da loja e uma distante; organizar em Manual (sem consulta externa) e Com Ligeiro; fixar uma parada; conferir a mesma numeração na tela, conferência de saída, imagem e texto.
5. **Relatórios:** rascunho não conta; taxa não informada não vira zero; exportar o relatório executivo em PDF; abrir um detalhe e voltar (mesmo período e aba).
6. **Retentativas:** “Não consegui entregar”, atualizar localização e referência, remover um campo, trocar de motoboy, propor taxa com aceite, encerrar com reembolso; repetir a ação não pode duplicar efeito. Com dois aparelhos: recusar em um e, com o outro sem comunicação, confirmar: o segundo não pode mostrar a decisão como feita nem sobrepor a recusa; ao repetir, avisa que foi atualizado em outro aparelho. Após recusa, a mensagem sugerida não oferece nova tentativa.
7. **Minha Loja:** expediente, números do dia, rota aberta de ontem visível, Caixa de Entrada, confirmações.
8. **Mais:** categorias, atalhos e retorno; Saúde dos serviços deve mostrar quantos foram verificados e nenhum verde sem evidência.
9. **Epoch1/FIN01 e Android:** conferência própria, com a conta e o aparelho autorizados.

## Homologação física com o APK: o que é real
O APK (761 e o seguinte) tem o perfil de produção: banco de dados real da loja e servidor `https://dfl-entregas.vercel.app`. **Não é ambiente isolado.**
- Tudo que for salvo, excluído, concluído ou acertado no aparelho vale de verdade e aparece nos outros aparelhos e relatórios. Epoch1 e FIN01 ligados: operações de dinheiro também.
- Pedido lançado com telefone de cliente e aviso autorizado pode gerar mensagem real pelo robô já em produção. Nos testes, use somente o seu próprio número, ou não marque o aviso.
- O servidor em produção ainda é o da `main`: o que depende de servidor novo (nova tentativa entre Site e Entregas, fatos da loja vindos do Site) **não pode ser homologado no APK**; homologar na HML.
- Seguro no APK: abrir, navegar, conferir telas, importação até o rascunho sem salvar, desempenho, dados e sessão preservados após instalar por cima.
- Cenários que gravam (retornos, caixa, acertos): fazer na HML.
