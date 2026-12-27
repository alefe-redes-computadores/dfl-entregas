# Matriz — parecer do Muse sobre a B762 e complementos (26/12/2026)

Candidata anterior `84911052` / APK 762: **reprovada**. Correções na PR #33. Homologação independente e física pendentes; integração Site × Entregas × BOT segue BLOQUEADA POR DEPENDÊNCIA EXTERNA; merge, produção e disparos reais em HOLD.

| Requisito | Estado | Evidência |
|---|---|---|
| P0-01 lote misto sem perda | implementado, aguarda Muse | `test-muse-p0-import` |
| P0-02 Keeta: cliente e valor | implementado, aguarda Muse | idem |
| P0-03 99Food: identificador não vira valor; GOLD 192 | implementado, aguarda Muse | idem, `test-v112-r82-inbox-mobile`, laboratório |
| P0-04 plataforma nunca cobra; GOLD 193 | implementado, aguarda Muse | `test-muse-p0-finance` (110 → receber 60), `components/routes/RouteMoneyPanel` |
| P0-05 HML não chega à produção | implementado, aguarda Muse | `test-muse-p0-isolation` |
| GOLD 194 seletor categorizado | implementado, aguarda visual | seletor de compra e lista de compras por categoria |
| Compra × estoque × Ligeiro | implementado, aguarda Muse | `test-stock-relational-integrity`; diagnóstico só leitura no Estoque |
| Mensagens compactas e paridade | implementado, aguarda Muse | `test-compact-operational-messages` (1, 3, 5, 10, 20) |
| Sem forma informada não vira dinheiro | implementado | cartão, mensagem, imagem, política do motoboy |

## Conferência visual (laboratório, 27/12 UTC)
- Importação (GOLD 192), financeiro da rota (GOLD 193) e seletor por categoria (GOLD 194): conferidos na tela renderizada.
- Achado na conferência: contorno duplo na busca do seletor. Corrigido na regra compartilhada dos campos (`1ea1bc08`). **Posterior à HML `77013c8e` e à APK 763**, que ainda têm o contorno duplo.

## Por que as certificações anteriores não pegaram os P0
Os testes usavam entradas limpas de uma origem só, conferiam trechos do código em vez do texto ou dado gerado, e a homologação não tinha teste de destino externo. Os novos testes usam lote misto, o resultado gerado e o registro real de pagamento; a regra está em `AGENTS.md`.

## Pendências conhecidas
- Ajuste retroativo de estoque em dados reais: não feito (exige autorização); o diagnóstico só mostra.
- "Editar compra já lançada" continua sendo estorno seguido de nova compra.
- `scripts/test-pr33-audit-contract.cjs` (workflow de outra branch) tem expectativas antigas.
