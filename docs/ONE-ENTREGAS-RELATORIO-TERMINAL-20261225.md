# DFL Entregas — relatório terminal (25/12/2026)

Mandato: "Absolute Terminal Engineering & Experience GOLD". Base homologada: `4069aed7`.

**Situação em uma frase:** os achados funcionais do Muse foram corrigidos e a nova candidata está na homologação; o APK de teste e a conferência visual contra o MASTER GOLD continuam pendentes.

## Identidade

| Item | Valor |
|---|---|
| Candidata HML publicada | `7a9a8cad48cbb5fd80cdff6085253f6fec66c3d5` (conferida em `/api/system/release`) |
| PR #33 | aberta, sem merge |
| Produção e `main` | não alteradas |
| APK principal | não gerado |

## Matriz G01–G09

O mandato descreve G01 a G09. Não há texto para G10–G12.

| # | Exigência | Situação | Como ficou |
|---|---|---|---|
| G01 | Importação sem perda | Fechado | Lote misto mantém cada pedido; repetido no lote entra e é alertado |
| G02 | "Pago" nunca vira cobrança | Fechado | "30 reais pago" lê valor e situação; a forma fica pendente até você escolher |
| G03 | Modalidade não destrói financeiro | Fechado | Divisão do pagamento é guardada quando vai para entrega da plataforma |
| G04 | Campos não se perdem | Parcial | ID, cliente e endereço corrigidos; item não vira endereço. A rota única em montagem continua pré-selecionada, por regra anterior |
| G05 | Troca de origem preserva | Fechado | Ao voltar à origem, os dados reaparecem |
| G06 | Relatórios com fonte única | Fechado com ressalva | Relatórios passou a usar o mesmo dia de Pedidos. Não reproduzi "rascunhos" nos totais: os relatórios só leem pedidos gravados |
| G07 | Duplicados | Fechado | Alerta por ID da plataforma ou por número e valor; você decide |
| G08 | Preenchimento ao colar | Fechado | Vale para caixa vazia; não sobrescreve correção manual |
| G09 | Pagamento dividido visível | Fechado no detalhe, edição e acerto | Histórico e relatórios não foram conferidos tela a tela |

## Demais seções

| § | Situação |
|---|---|
| 05 "Avisar no WhatsApp" marcado | Mantido |
| 06 Motoboy avulso iFood | Não alterado; coberto pelos testes existentes, sem nova conferência em tela |
| 07 Ligeiro | Responde rotas abertas, retornos, atenção, a receber, queda de canal e aumento de fornecedor |
| 08 Retorno e nova tentativa | Prévia da mensagem (quem envia é a pessoa) e acesso em "Mais". D01–D05 não foram reauditados um a um |
| 09 Fidelidade visual | **Pendente.** `DFL-ENTREGAS-MASTER-GOLD.pdf` não está nos anexos, no repositório nem no Drive |
| 10 Persistência e proteções | Sem migração; banco local, identidade do app e Epoch1 não alterados |
| 11 APK de homologação | **Bloqueado por configuração** (abaixo). Filtro de estoque: deixou de ser lembrado por decisão de 21/12, não é defeito |
| 12 Superfícies não verificadas pelo Muse | Continuam sem rodada completa |

## Evidências

- Suíte local completa e laboratório de navegador a 320 px: aprovados.
- Conferência em navegador com banco de testes: colar e preencher, aviso de forma, ida e volta de origem, respostas do Ligeiro, parcelas no detalhe, prévia do retorno e item em "Mais", sem erros de tela nem sobra lateral.
- CI de `6a058367` (mesmo código da candidata): todos aprovados. O commit publicado só altera documentação.
- Desempenho: não medido nesta rodada.
- Na HML publicada conferi apenas a revisão servida; os fluxos não foram repetidos lá.

## Integração, mensagens e dados

- Contrato Site × Entregas: sem alteração. A sessão do Site foi avisada da nova revisão.
- BOT e envio de mensagens: sem alteração. Nenhuma mensagem real foi enviada.
- Migrações: nenhuma. Registros antigos continuam válidos.
- Testes antigos atualizados por decisão deste mandato: repetidos no lote deixam de ser descartados; a divisão deixa de ser apagada.

## Arquivos

30 alterados em relação a `4069aed7` (491 inserções, 95 remoções). Novos: `LigeiroAnswerCard.tsx`, `useOriginMemory.ts`, `RedeliveryContact.tsx`, `ligeiro-answers.ts`, `redelivery-message.ts`, `test-terminal-import-gold.cjs`.

## Pendências

1. **APK de homologação:** o GitHub não tem as configurações do Firebase de teste (`DFL_HML_*`). Lista e passo a passo em `docs/DFL-HML-ANDROID-INFRAESTRUTURA-20261221.md`. Também é preciso registrar lá o app Android `com.dfl.entregas.hml`.
2. **MASTER GOLD:** enviar o arquivo para a conferência visual.
3. **Certificação independente** da nova candidata, homologação física, merge e APK principal seguem dependendo de você.
