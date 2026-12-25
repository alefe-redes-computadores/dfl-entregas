# Dependências do BOT para fechamento integrado (25/12/2026)

Registro para a engenharia do BOT. O Entregas não altera o BOT de produção nem envia mensagens: textos, políticas e envio são do Guardian ONE.

| Frente | O que o Entregas já faz | O que falta no BOT | Sem isso |
| --- | --- | --- | --- |
| Retentativas (D01–D05) | Recebe o pedido do Site, registra o pedido informado por telefone, cobra a taxa aceita e propaga o destino | Textos aprovados para as etapas de nova tentativa; envio e confirmação de entrega da mensagem | O operador avisa o cliente manualmente |
| Campanhas e texto sazonal | Não envia `campaign_message` em pedido manual | Gravar o campo publicado e aplicá-lo aos avisos; definir consulta do texto vigente para pedido manual | Avisos saem sem o texto sazonal |
| Respostas dos clientes | Nenhuma resposta chega ao app | Encaminhar a resposta ligada ao pedido (identidade do pedido, texto, horário) | L23 (contato proativo) não pode ser implementado: não há como saber se o cliente já respondeu |
| Preferências de comunicação | Guarda o consentimento por pedido informado no lançamento | Publicar o pedido de "não receber mensagens" por contato, com data e origem | O app não consegue garantir o silêncio de quem pediu |

## Requisitos para qualquer integração

- Mensagem identificada por pedido e versão, repetição sem efeito.
- Ausência de dado nunca significa consentimento.
- Homologação sem disparo real nem dado produtivo.
