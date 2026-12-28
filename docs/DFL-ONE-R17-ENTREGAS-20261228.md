# Guardian R17 — Entregas (28/12/2026)

Parecer preliminar do Muse sobre `d1b297bb`: HOLD residual. Sem merge, produção, BOT ou mensagens reais.
Em 28/12 o dono mandou publicar a candidata R17 na homologação do Entregas assim que a Vercel liberar.
A publicação substitui a `d1b297bb`; o documento completo do Muse, se chegar depois, entra em nova rodada.

| Item | Causa encontrada | O que mudou | Evidência | Falta |
|---|---|---|---|---|
| E01 acesso bilateral | Proteção da Vercel no Site HML | Link temporário (~24 h) só no Site HML; produção intacta. Revogar ao fim da homologação | Endereço responde pela integração da Vercel | Ensaios do Muse (abrir, reabrir, validade, revogar) |
| E02 NOT_ISSUED | Pedido fictício avançado até "encerrado" não recebe link novo (regra D05); a tela só mostrava o código | Estado atual por cenário, ações desligadas no encerrado e explicação | `test-hml-tracking-gate` | Conferência na HML |
| E03 importação | "Site" não iniciava outro pedido: fundia no rascunho 99Food ou virava nome | Linha/cabeçalho do Site separa o pedido; origem a confirmar, texto preservado | `test-r16-import-identity` | Conferência com o texto real do Muse |
| E04 contadores | Regras iguais nos cenários testados; o recorte (dia × período) não estava dito | Início: "Pedidos do dia"; Relatórios sempre dizem as datas somadas | `test-r15-indicators-search`, `test-r16-counter-authority` | Conferência humana na HML |
| D02×D04 (achado do executor do Site) | Encerrar um retorno deixava o pedido do cliente sem resposta, e a taxa proposta ainda podia ser aceita | O encerramento responde como recusa e informa o Site; taxa já recebida não é alterada (decisão humana) | `test-redelivery-closure` | Ensaio integrado no Site |
