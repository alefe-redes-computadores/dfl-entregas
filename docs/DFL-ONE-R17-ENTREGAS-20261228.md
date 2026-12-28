# Guardian R17 — Entregas (28/12/2026)

Parecer preliminar do Muse sobre `d1b297bb`: HOLD residual. Sem merge, produção, BOT ou mensagens reais.
Candidata R17 ainda **não publicada** na homologação (aguarda o documento completo do Muse e a cota diária da Vercel).

| Item | Causa encontrada | O que mudou | Evidência | Falta |
|---|---|---|---|---|
| E01 acesso bilateral | Proteção da Vercel no Site HML | Link temporário (~24 h) só no Site HML; produção intacta. Revogar ao fim da homologação | Endereço responde pela integração da Vercel | Ensaios do Muse (abrir, reabrir, validade, revogar) |
| E02 NOT_ISSUED | Pedido fictício avançado até "encerrado" não recebe link novo (regra D05); a tela só mostrava o código | Estado atual por cenário, ações desligadas no encerrado e explicação | `test-hml-tracking-gate` | Conferência na HML |
| E03 importação | "Site" não iniciava outro pedido: fundia no rascunho 99Food ou virava nome | Linha/cabeçalho do Site separa o pedido; origem a confirmar, texto preservado | `test-r16-import-identity` | Conferência com o texto real do Muse |
| E04 contadores | Regras iguais nos cenários testados; o recorte (dia × período) não estava dito | Início: "Pedidos do dia"; Relatórios sempre dizem as datas somadas | `test-r15-indicators-search`, `test-r16-counter-authority` | Conferência humana na HML |
