# Convergência institucional da loja — patrimônio do Entregas e contrato proposto

Origem: adendo do proprietário "Institutional Knowledge & Store Convergence Gold" (23/12/2026). Levantado por leitura do código; nada aqui foi exercitado entre os dois sistemas.

## O que o Entregas tem (aba Loja)

| Capacidade | Onde | Modelo |
| --- | --- | --- |
| Horários semanais | `store/store_settings.schedule` | dia 0–6 → `{active, shifts:[{start,end}]}` (vários turnos) |
| Pausas programadas | `.pauses` | `{id,start_date,end_date,reason?}` |
| Datas excepcionais | `.holidaysOverrides` | data → `{date,active,shifts}` |
| Estado do expediente | `.isOpen` + recibo de turno | muda só por transação (`updateStoreSettings`), com equipe |
| Endereço de origem | `.storeAddress` | texto, com autocompletar |
| Modo de entrega por plataforma | `.marketplaceDeliveryModes` | `dfl` ou `platform` |
| Regra de vigência | `lib/operational-time.ts` `operationalDaySchedule` | pausa vence feriado, que vence a semana |

Padrões: calendário operacional em `America/Sao_Paulo`; escrita remota confirmada antes de afirmar estado; falha desfaz a alteração local.

Legado: `openingTime/closingTime` 18:00–23:59 é o padrão antigo do Entregas, diferente do horário público do Site (o parecer Muse viu 18:00–23:00 × 23:59).

## O que o Site tem (conferido na branch `claude/lucid-bell-5r2q6o`)

`settings/loja` (modo auto/forçado, `schedule` por dia `{enabled,open,close}` com um turno, `exceptions {date,closed,open?,close?,label?}`), `settings/orderScheduling`, `settings/commercial`, `settings/delivery`, `settings/officialChannels`.

Não há hoje sincronização de horários entre os dois: são duas autoridades independentes. Não foi verificado se os ambientes usam o mesmo projeto Firebase.

## Autoridade por campo (horários confirmados pelo executor Site em 23/12/2026)

| Campo | Autoridade | O outro lado |
| --- | --- | --- |
| Horário público, exceções, fechamento temporário, canais, pagamentos, cardápio | Site (`settings/*`) | Entregas lê; nunca sobrescreve |
| Expediente real, equipe, caixa, pausas operacionais | Entregas (`store/store_settings`) | Site não altera; só consome estado autorizado e público |
| Endereço e contatos institucionais | Site (central institucional) | Entregas lê e usa como origem, com confirmação humana antes de trocar a origem das rotas |

Regras: leitura em um sentido por campo; sem escrita cruzada; valor ausente nunca vira padrão apresentado como fato; dado velho é marcado como tal; HML só lê HML. Enquanto não houver leitura integrada, divergência é mostrada ao gestor, não corrigida sozinha.

Conversão necessária: o Entregas aceita vários turnos por dia e o Site, um. Não achatar em silêncio.

Leitura disponível no código do Site (commit c5031d1, ainda não publicado em HML nem produção; não exercitada daqui): `GET /api/public/store`, sem autenticação, `no-store`, `{ok, schemaVersion:1, hours|null, profile|null, channels[], payments}`; 503 `STORE_UNAVAILABLE`. `null`, 503 e fato ausente significam "não confirmado"/"não informado", diferente de "recusado"; o Entregas não completa com valor próprio. Leitura implementada no Entregas (23/12/2026): `GET /api/integration/site-store` (ponte somente leitura para o Site do mesmo ambiente), comparação em `lib/operation/store-knowledge.ts` (horários, plataformas, endereço), sugestão do Ligeiro na Loja e "Manter como está" gravado em `store_settings.siteKnowledgeKept`. Nada é alterado automaticamente.

Estado: exercitado em laboratório com resposta simulada do Site; **não** exercitado contra o Site real (a rota ainda não está publicada). Pedido ao executor do Site: campo aditivo `channelStates` para distinguir canal desativado de não publicado.

Fora desta etapa (evolução futura): formas de pagamento e conhecimento aprendido no Entregas, e a convergência inversa Entregas → Site (só com revisão e publicação pelo Admin).
