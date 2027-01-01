# Coordenação com Site e mensageria (E01-R2)

Itens fora da autoridade do Entregas. Nada abaixo foi simulado no app: enquanto os executores respectivos não entregarem, a interface mostra apenas o que existe de fato.

## 1. Número comercial manual (propagação para mensagens)
- **O que o Entregas faz:** grava `order_id` na criação do pedido manual (Loja/WhatsApp/balcão). Formatos: `AAMMDD-NNN` (aparelho 1), `AAMMDD-ANNN`, `-BNNN`… (demais aparelhos), `AAMMDD-0XXXX-NNN` (espaço provisório). Documentado em `docs/E01-R2-COVERAGE.md`.
- **O que a mensageria precisa garantir:** continuar propagando `order_id` como `order_number` sem validar por regex de 6 dígitos nem truncar/transformar (hoje `manualMessagingPolicy` envia `order_number` quando `order_id` existe; o worker/templates não devem reformatar o valor).
- **Aceite:** mensagem de pedido manual criada no Entregas mostra exatamente o `order_id` salvo.

## 2. Estados reais de mensagem (recibos)
- **Contrato atual (v1):** `pending / sent / processing / suppressed / failed / dead_letter / unknown`, com `providerAccepted` e `failureCode`. **Não há** recibo de entrega/leitura.
- **Como o Entregas mostra:** Aguardando, Enviada (aceite do provedor, nunca "Entregue"), Superada, Suprimida, Falha (só quando a origem marca falha confirmada) e "Sem confirmação". "Entregue" só aparece se a fonte trouxer `delivered`/`read`.
- **Pedido ao executor da mensageria:** expor recibo de entrega (`delivered_at`, `read_at` ou estado equivalente) no mesmo documento/endpoint de auditoria por pedido. Quando existir, o mapeamento `userMessageLabel` já cobre `delivered/read → Entregue`; basta alimentar o campo (teste `message-user-states.test.ts`).

## 3. EN06 — baixa de entrega confirmada no Site
- **Estado:** depende de integração Site/VPS; não reproduzível localmente. A fila "Baixas do Site aguardando sincronização" já existe e nunca repete a baixa.
- **Pedido ao executor do Site:** confirmar, com pedido real de homologação, que a baixa feita no Entregas chega ao Site na primeira tentativa e que reenvio é idempotente; informar o id do pedido de teste (sem dados pessoais) para registrar a evidência no passo 9 de `docs/E01-R2-HOMOLOGACAO.md`.
