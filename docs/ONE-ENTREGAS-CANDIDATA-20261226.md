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
| D03 mensagens automáticas | não implementado: só após homologação | — | — |

## Certificação automatizada (26/12/2026)
- Código certificado: `08e546057a8749bf16737df29f4b1775c5201fd8`. No GitHub: emulador do Firestore, busca e regressões, laboratório de telas (320, 360, 390, 412 e 430 px), build estático e proteção do Centro de Acompanhamento aprovados. Laboratório de telas local no mesmo código: aprovado nas 5 larguras.
- **APK 761** (execução 51999457432, desse mesmo commit): perfil igual ao da B759 (Epoch1 e FIN01 ligados, origem `https://dfl-entregas.vercel.app`), certificado de assinatura estável `23:EC:9C:…:0C:FB` conferido na compilação, identificador `com.dfl.entregas`, versão acima da 759. Artefato `DFL-Entregas-761-08e54605…` (zip `sha256:2ac76d028f84457824c62936cb336c9f59d1c862650e87ffeefce2e0480059c0`), disponível até 09/01/2027.
- **HML ainda não atualizada:** a Vercel recusou pelo limite diário de publicações. A HML serve `f06c706e` (código do `78b0d805`), **sem as duas correções de retorno**. Publicar o commit `9b17aa41` (código igual ao do APK 761) quando o limite liberar. Até lá, homologar os retornos só no APK.
- O APK não foi baixado nem instalado por esta sessão: instalação por cima, dados e sessão preservados são itens da homologação física.
- A candidata fica preservada durante a homologação.

## Correções antes do APK (26/12/2026)
- **Confirmação antes do servidor:** decisão, aceite, encerramento, devolução e reinserção de retorno só aparecem como feitos depois da resposta do servidor; enquanto isso a tela diz que está aguardando. Sem conexão, nada é registrado.
- **Mensagem após recusa da loja:** não volta a oferecer nova tentativa; rascunho antigo não sobrevive à decisão nova.
- Ensaio nos emuladores com dois aparelhos: recusa persistida e não sobrescrita pelo aparelho sem comunicação; aviso “atualizado em outro aparelho” na repetição.
- **Robô de mensagens:** o contrato foi conferido com o código do Site (recusa, confirmação grátis, taxa; repetição igual; versão antiga barrada). O envio automático continua desligado: faltam no robô os modelos com textos aprovados pelo dono, o aceite dos eventos e o laboratório de envio simulado. Confirmação de entrega ou leitura não foi verificada.
- Desistência do cliente é registrada por “Encerrar sem entregar”, com o motivo.

## Limites declarados
- Entrega e leitura de mensagens a clientes não são medidas (dependem do BOT).
- Retorno ao Site da taxa de nova tentativa recebida aguarda o contrato do Site.
- Recusa de nova tentativa e uso em dois aparelhos não foram exercitados na tela.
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
