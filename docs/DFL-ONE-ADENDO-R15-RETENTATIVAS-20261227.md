# Adendo R15 "Absolute Cross-Platform Closure": retentativas D01–D05 (27/12/2026)

Cumulativo, mesma PR #33. Envio real de mensagens, webhooks produtivos, merge e produção seguem em HOLD.
Referências: 81 capturas de 21/12 (`ONE-RETENTATIVAS-HERANCA-20261221.md`), decisões D01–D05 de 23/12 e
certificação cruzada do Site (26/12, `DFL-ONE-RETENTATIVAS-CERTIFICACAO-CRUZADA-20261226.md`, repositório do Site).

## Lacunas fechadas nesta rodada (confronto das capturas com as telas atuais)

| Desenho | Lacuna | Entrega |
|---|---|---|
| OI16/OI18 (16, 18, 19) | condições da nova tentativa escondidas numa taxa opcional | três condições à vista; "Definir posteriormente" não confirma nem promete; nota da remuneração do motoboy |
| OI06 (24, 29) | cartão da entrega reinserida igual ao de uma entrega comum | "2ª tentativa · aguardando saída / na rua", localização atualizada, referência e taxa (sem nova taxa, a receber ou recebida) |
| OI12 (37) | realocar uma entrega só pela edição do pedido | "Realocar entrega" no pedido: quem sai, quem recebe, o que muda; só rota aberta do mesmo dia; grava por `updateDelivery` |
| OI17 (43–45) | mensagem sugerida única para pedido fora do Site | texto conforme o que chegou: localização, só referência ou só o endereço; o app continua sem enviar |

Pedidos do Site continuam com os textos aprovados pelo proprietário em 26/12.

## Estado por decisão

| Item | Estado | Evidência automática | Falta |
|---|---|---|---|
| D01 grátis por padrão; taxa só com aceite | implementado, aguardando certificação | `test-redelivery-fee`, `test-redelivery-request`, `test-r15-redelivery-closure-ui`, laboratório de telas | ensaio hospedado nas duas HML; aparelho |
| D02 cliente pede pelo acompanhamento; loja confirma | implementado, aguardando certificação | `test-redelivery-request`, `test-redelivery-integrity`; rota assinada exercitada com emuladores | ensaio hospedado nas duas HML |
| D03 mensagens preparadas, envio real desligado | preparado e desligado | ensaios do robô no repositório do Site (simulados) | publicar e ligar dependem de autorização |
| D04 encerramento humano | implementado (manual e plataforma; pedido do Site é cancelado no Admin do Site) | `test-redelivery-closure`, laboratório de telas | certificação independente |
| D05 validade e continuidade do link | implementado; capacidade de link reutilizável desligada | `test-d05-reusable-link` | ativação e ensaio conjunto dependem de autorização |

## Conferido nas demais capturas (já atendido, sem mudança)

Rota atualizada e mensagem incremental (34–36), reaproveitamento de localização (30–32), linha do tempo (28),
copiar e revogar o link (20, em Mais › Acompanhamento), central de avisos (33). "Reenviar pelo robô" (20) e
receber localização por WhatsApp e escolher o pedido (49–50) dependem do robô, que segue desligado.

## Limites
- Laboratório usa dados sintéticos e o pedido real de ponta a ponta entre as duas HML ainda não foi feito.
- A emissão `delivery.failed` depende de `DFL_DELIVERY_FAILED_EMIT`: ligada só na homologação (27/12, autorizada), vale na próxima publicação; produção inalterada. Ativar não certifica a integração.
- Não há evento para o cliente desistir nem para encerramento sem entrega; por isso não há mensagem para eles.

## Evidência bilateral (27/12, ~19:25 UTC, relatada pelo executor do Site)
- Site `a9285635` contra Entregas `a9dd71a7`, local, envio simulado e sem requisição externa: 4 de 4 ensaios
  (entregas-bot 12 cenários, isolamento de link, redelivery-bot 13 cenários, recibos de entrega).
- Neste repositório o Site rodou `test-redelivery-{closure,fee,integrity,request,step1}`, `test-d05-reusable-link` e
  `test-r15-redelivery-closure-ui`: aprovados. Nenhum contrato mudou dos dois lados.
- Isso não é o ensaio hospedado HML × HML, que continua pendente.

## D05: ativação controlada só na homologação (28/12/2026)

Pedido do proprietário: preparar a ativação da D05 exclusivamente em HML, sem mensagem real e sem efeito produtivo.

- A opção é `link_policy` na capacidade do tenant fictício (`DFL_HML_A`). Ações `d05_on` e `d05_off` no Centro de
  Homologação: botão "Ligar ensaio" em `/hml` (ou `scripts/hml/muse-hml-tracking.cjs d05_on|d05_off`). Nasce desligada; `restore` volta a desligar.
  `d05_on` também libera a origem `dfl_site` enquanto durar o ensaio; `d05_off` devolve só `manual` e revoga os links reutilizáveis já emitidos. O modo segue manual.
- Preparado não é ativado: ligar faz parte do ensaio conjunto, com o Site avisado e sem sessão de homologação em curso.
- Em produção nada muda: a rota responde 404 fora da HML.

Ensaio D05 (depois de publicada a candidata): 1) `restore`; 2) `d05_on`; 3) `issue saiu`; 4) abrir o link duas vezes;
5) revogar em Mais › Acompanhamento e confirmar que não abre; 6) emitir de novo, `advance saiu` e conferir só consulta;
7) `d05_off`. O prazo de 48 h e o de 30 dias são cobertos por teste automático (`test-d05-reusable-link`), não pelo ensaio.

## Publicação para o ensaio conjunto (28/12/2026, 10:19 UTC)

- Entregas `9aa9b09d1f2eff534e1f1a3273260686c5ff8f31` (`dpl_2JoXsYFrfTpQWrkJ9oXZyfrqw19e`), com `DFL_DELIVERY_FAILED_EMIT` ativo só na HML.
- Site `2f0f275ab0bdff99cfcc48b5b62e7fc6997ddbea` (`dpl_G9uN5pWWMBnVrxDCi1KAyyhyGwEA`).
- Neste SHA do Entregas, 12 testes locais de retentativa, acompanhamento e D05 aprovados. O ensaio hospedado HML × HML continua pendente; D05 desligado.
