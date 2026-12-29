# Dependências do BOT para fechamento integrado (25/12/2026)

Registro para a engenharia do BOT. O Entregas não altera o BOT de produção nem envia mensagens: textos, políticas e envio são do Guardian ONE.

| Frente | O que o Entregas já faz | O que falta no BOT | Sem isso |
| --- | --- | --- | --- |
| Retentativas (D01–D05) | Recebe o pedido do Site, registra o pedido por telefone, cobra a taxa aceita, devolve ao Site a taxa recebida e sugere ao operador os textos aprovados (26/12) | Candidata pronta no repositório do Site (`docs/integration/redelivery-bot/`), testada com envio simulado; falta autorização para publicar e ligar. Entrega e leitura não são registradas | O operador avisa o cliente manualmente |
| Campanhas e texto sazonal | Não envia `campaign_message` em pedido manual | Gravar o campo publicado e aplicá-lo aos avisos; definir consulta do texto vigente para pedido manual | Avisos saem sem o texto sazonal |
| Respostas dos clientes | Nenhuma resposta chega ao app | Encaminhar a resposta ligada ao pedido (identidade do pedido, texto, horário) | L23 (contato proativo) não pode ser implementado: não há como saber se o cliente já respondeu |
| Preferências de comunicação | Guarda o consentimento por pedido informado no lançamento | Publicar o pedido de "não receber mensagens" por contato, com data e origem | O app não consegue garantir o silêncio de quem pediu |

## Recebimento preparado no Entregas (29/12/2026, L23) — desligado

`POST /api/integration/customer-replies`, JSON: `event_id`, `type` (`customer.replied`, `customer.opted_out`, `customer.opted_in`), `phone_e164`, `occurred_at` e, opcional, `order_id`. Qualquer outro campo (inclusive texto da conversa) recusa o envio. Assinatura igual à do Site (`x-dfl-timestamp`, `x-dfl-signature: sha256=HMAC(timestamp.corpo)`, `x-dfl-event-id`), com segredo próprio.

Só funciona com `DFL_BOT_REPLIES_ENABLED=true`, `DFL_BOT_REPLIES_SIGNING_SECRET` e `DFL_BOT_REPLIES_PHONE_PEPPER`. Sem eles responde 503 e nada é lido ou gravado. Ligado, guarda só o fato e o horário, pela impressão do telefone, e os avisos manuais do Entregas deixam de ser enviados a quem pediu silêncio. Trocar o PEPPER ou desligar faz os pedidos de silêncio deixarem de valer no Entregas.

Falta, no BOT: enviar esses fatos. Nada foi ativado. Os avisos de pedidos do Site continuam sob a responsabilidade do Site/BOT.

## Requisitos para qualquer integração

- Mensagem identificada por pedido e versão, repetição sem efeito.
- Ausência de dado nunca significa consentimento.
- Homologação sem disparo real nem dado produtivo.

## Recuperação e histórico de mensagens (MSG01–MSG09, 25/12/2026)

O dono relatou: telefone e autorização incluídos depois do cadastro; a conferência de avisos deu erro e o histórico não ajudou; a etapa seguinte, ao avançar o pedido, chegou ao cliente.

| Camada | Situação |
| --- | --- |
| Entregas | Recuperação conferida e autorizada na própria ficha; consulta automática ao abrir a aba; cada falha tem explicação própria. Envio das etapas futuras sem alteração. |
| Site | `manual-recovery-review` precisa de `DFL_BOT_RECOVERY_ENABLED=true` e acesso ao banco de mensagens. **Não confirmado** em produção (a lista de variáveis consultada veio incompleta). |
| BOT / banco | `dfl-messaging-ingest` precisa de `DFL_BOT_RECOVERY_ENABLED=true` e da função `dfl_bot_available_stages_v1`. Valor do segredo **não confirmado**. |

Causa exata do erro relatado: **não determinada** (os registros de execução do servidor guardam 1 hora e o teste é anterior). Conferir no aparelho com a candidata que traz este lote: a ficha passa a dizer se o recurso está desligado, se o servidor não respondeu ou se não há conexão.

Fora do alcance do Entregas: reenvio de falha confirmada pelo próprio app (o BOT controla as tentativas e não expõe contrato de reenvio para pedido manual) e recibo de entrega/leitura além do que a auditoria já devolve.
