# Entregas · prontidão de lançamento (PR #33) — 28/12/2026

Sem merge, publicação produtiva, migração ou ativação do BOT. Complementa o parecer de `DFL-ONE-R17-ENTREGAS-20261228.md`.

## Versões

| Peça | Versão |
|---|---|
| Entregas · código | `77089677` (`f310417d` + regra do Pix); depois dele, só documentos |
| Entregas · homologação Web | `770896770021`, conferida em `/api/system/release` |
| Entregas · APK de homologação | execução 765 do `main.yml`, a partir de `77089677` |
| Site · candidata reconciliada | `95291397` (PR #188), verificações automáticas verdes; ensaios de retentativa feitos na `8b73c1e1` |

## O que foi certificado nesta rodada (laboratório local, envios simulados)

- Três ensaios conjuntos contra o Site `8b73c1e1`: BOT integrado (12 cenários), mensagens da retentativa (13), isolamento do link. Passaram.
- Navegador, Site `7db470d0`: pedido do Site até a rota, falha, pedido de nova tentativa com telefone errado (recusado) e certo, taxa de R$ 5,00, aceite, reinserção, baixa e recebimento. Pedido de R$ 29,00 preservado.
- Navegador, Site `8b73c1e1`: loja recusa; repetir o mesmo recado agora avisa o cliente e não envia; recado novo reabre o pedido.
- O `7db470d0` tinha verificações vermelhas; corrigidas pelo executor do Site antes da `8b73c1e1`.

## Regra do Pix (dono, 28/12)

Antecipado só sai confirmado; na entrega ou retirada sai com cobrança pendente. O Entregas passa a receber a escolha do Site (`pixMoment`) e aplica a mesma regra na conferência de saída, no início da rota, na transferência de parada para rota que já saiu e na baixa de retirada. Pedido sem a escolha gravada não muda; trocar a forma de cobrança libera.

Navegador, Site `95291397`: Pix antecipado bloqueou a saída com aviso e atalho para o pedido; confirmado pelo painel do Site, a rota saiu; Pix na entrega saiu direto como "Cobrar · Pix". Retirada: coberta pelo teste `test-site-pix-momento.cjs`, sem jornada no navegador. Bateria completa: 520 suítes sem erro.

Troca do momento pelo gestor (Site `84664a0c`), tratada em `19c7778e`: antecipado passa a travar, entrega libera, Pix confirmado não volta, a troca não vira etapa e pedido que já saiu não passa a exigir antecipação (nesse caso o Site pode mostrar "antecipado" e o Entregas mantém "entrega"). Muda só o servidor: o APK 765 continua válido. Publicação na homologação autorizada pelo dono em 28/12 (Muse não estava testando); antes dela, a versão no ar era `770896770021`. Conferir em `/api/system/release`.

## Contadores reconciliados (tela × banco do emulador)

17 registros no banco, 4 deles de acompanhamento sintético (fora das contas) = **13 pedidos**.

| Tela | Valor | Conferência |
|---|---|---|
| Relatórios · pedidos | 13 | 9 entrega da loja/Site + 4 plataforma, retirada ou balcão |
| Relatórios · valor | R$ 572,40 | soma dos 13 |
| Relatórios e Pedidos · concluídos / pendentes | 4 / 9 | 3 entregas + 1 Keeta retirada |
| Origem | Loja 7, Site 3, Keeta 1, 99Food 1, iFood 1 | = 13 |
| Início · rotas abertas / em rota | 3 / 5 | paradas não concluídas das rotas abertas |
| Início · a cobrar em rota | 4 · R$ 188,40 | 42,50 + 87,90 + 29 + 29 |
| Início · retorno previsto | R$ 250,00 | 150 + 50 + 50 |
| Início · troco em espécie / via Pix | R$ 50,00 / R$ 70,50 | fundo de R$ 50 cobre o primeiro troco; o resto é Pix |

Observação sem correção: a rota que perde o único pedido por reinserção aparece como "Finalizada · 0/0 pedidos". O histórico da tentativa fica no pedido; nada se perde.

## Dados, regras e configuração

- A PR não altera regras nem índices do Firestore em produção; acrescenta só `security/firestore.hml-entregas.candidate.rules` (homologação, não publicada).
- Homologação Web: `DFL_TRACKING_LEGACY_TENANT_ID=DFL_HML_A` criada só no projeto HML e incluída na publicação `f310417d`.
- Backup do banco de produção: **não conferido** (sem acesso ao console do Firebase). Ver gates externos.

## BOT: migração e volta (ensaiadas em banco descartável, nada aplicado)

Produção lida em 28/12 (somente leitura): corpo de `dfl_bot_reserve_send_v1(uuid,text)` com md5 `669939301c3a479d096b83fb6ffb0004`, `dfl-messaging-ingest` v78, `dfl-messaging-worker` v97, nenhuma linha de retentativa e nenhuma mensagem em fila.

Ligar (ordem): 1) Site publicado com tudo desligado; 2) `reserve-redelivery.PROPOSAL.sql`; 3) `worker`, depois `ingest`; 4) chaves no robô e no Site; 5) canário no número do dono.

Voltar (ordem): 1) desligar `DFL_REDELIVERY_NOTICES` e `DFL_BOT_REDELIVERY_ENABLED`; 2) republicar `ingest` v78 e `worker` v97 a partir de `redelivery-bot/baseline/` (Site); 3) `reserve-redelivery.ROLLBACK.sql`. Não apagar trava, fila nem recibos.

Ensaio: aplicar, desfazer, reaplicar e desfazer. Depois de cada volta o md5 foi exatamente o de produção, com os mesmos privilégios; uma linha de retentativa ficou `STAGE_NOT_SENDABLE` e a saída normal seguiu `RESERVED`. Não ensaiado: republicação das funções no Supabase.

## Android

O APK 764 (`f310417d`) **não tem a regra do Pix** e fica substituído. Arquivo `DFL-Entregas-765-77089677.apk`, conferido depois de baixado:

| Item | Valor |
|---|---|
| Pacote | `com.dfl.entregas` |
| Versão | versionCode 765, versionName 1.0 |
| Assinatura | SHA-1 `D5601C8C2D17E73C00FB3989B91E183353EBD74B` · SHA-256 `23EC9C8D…6130CFB` (a mesma das anteriores) |
| Revisão embutida | `770896770021f4b6745de9548ce30ca5dff85957` |
| Perfil | Epoch1 e FIN01 ligados; servidor `https://dfl-entregas.vercel.app` |
| SHA-256 do arquivo | `661ed92e4a9fde9599ba39abb063308ce6cfc691c6a11688737742c697cd25e2` |

Dois limites da homologação física:
- Usa identidade de produção e **grava nos dados reais**. Usar só pedidos de teste próprios, sem telefone de cliente.
- O que depende do servidor chama a **produção atual, sem esta PR**. Link de acompanhamento, retentativa e regra do Pix com o Site se homologam na Web HML, não no APK.

A variante isolada (`com.dfl.entregas.hml`, `apk-hml.yml`) nunca compilou: depende das variáveis `DFL_HML_FIREBASE_*` e do app registrado no Firebase.

## Roteiro da homologação publicada D01–D05

Endereços: Entregas `dfl-entregas-tracking-hml.vercel.app/hml` e Site `dfl-site-tracking-hml.vercel.app`, com as contas de teste. Dados fictícios.

Preparo, uma vez no início da sessão (apaga os cenários anteriores):
1. Entregas `/hml`: "Entrar com a conta de administrador de teste".
2. "Preparar / restaurar cenários".
3. "Ligar ensaio". A ordem importa: sem o passo 2 o ensaio não liga.

Pedido:
4. No Site, fazer um pedido de entrega em dinheiro; aceitar e avançar até "Em Produção".
5. No Entregas, Caixa de Entrada (Site): "Vincular rota" → "Criar nova rota" → motoboy → "Criar rota e vincular". Na rota, "Conferir e iniciar rota".
6. No pedido, "Histórico e acompanhamento" → "Emitir link privado" → "Copiar link para o cliente". Abrir o link no celular.
7. Na rota, "Não consegui entregar". Com o commit f9571bd5 publicado, o envio ao Site é automático e o botão "Homologação: enviar atualizações ao Site" (em Retornos) fica como reserva; antes disso, tocar nele após cada ação.

| Item | Passos | Esperado |
|---|---|---|
| D01 sem taxa | Cliente: "Pedir nova tentativa" + 4 últimos do telefone. Loja: em Retornos, escolher a rota e "Reinserir na rota selecionada" | Cliente volta a ver "Saiu para entrega"; total igual |
| D02 com taxa | Repetir a falha; loja: "Cobrar nova taxa de entrega", R$ 5,00, "Propor taxa ao cliente"; cliente aceita | Telefone errado não muda nada; duplo toque conta uma vez; total do pedido preservado |
| D02 recusa | Loja: "Recusar"; cliente repete o mesmo recado, depois um novo | Primeiro avisa e não envia; o segundo reabre |
| D02 × D04 | Com taxa proposta e tela do cliente aberta, loja: "Encerrar sem entregar" → "Confirmar encerramento"; cliente tenta aceitar | Aceite não passa; nunca aparece "Pedido cancelado" |
| D03 mensagens | Conferir a prévia em Retornos | Textos preparados; **nenhuma mensagem sai** |
| Pix antecipado | No Site, pedido com Pix antecipado; no Entregas, vincular e tentar iniciar a rota; confirmar o Pix no Admin do Site; iniciar de novo | Antes: saída bloqueada com aviso. Depois: sai |
| Pix na entrega | Pedido com Pix na entrega, mesma rota | Sai direto, com cobrança pendente |
| D05 link | Reemitir o link; "Revogar link" | O link antigo para de abrir |

## Parecer

**Candidata pronta para a homologação independente e física. Produção: sem GO** até os gates abaixo.

## Gates que exigem intervenção externa

1. Muse: homologação publicada D01–D05 pelo roteiro acima.
2. Dono: homologação física do APK novo no S24 Ultra.
3. Dono: confirmar no console do Firebase que há backup (recuperação pontual ou exportação agendada) do banco de produção, antes do merge.
4. Dono: autorizar merge e publicação produtiva (Site e Entregas).
5. Dono: autorizar migração e ativação do BOT, e o canário com o número dele.
6. Dono, opcional: registrar o app `com.dfl.entregas.hml` no Firebase e criar as variáveis, se quiser APK isolado.
7. Dono: avisar o fim da homologação para revogar o link temporário do Site HML.

## Convergência bilateral (29/12, UTC) · contra o Site 0bb79e23

Laboratório com os dois apps, navegador e emuladores; a homologação hospedada continua por fazer. O texto do parecer do Muse não foi recebido.

Conferido sem mudança de código:
- Pix antecipado: saída bloqueada sem confirmação; liberada depois. Na entrega: sai com cobrança pendente.
- Confirmação repetida não duplica (`changed:false`); valor diferente é recusado; pedido pago não troca de momento.
- Troca do momento antes da saída reflete na rota; repetida não duplica. Depois da saída o Site recusa, assim que recebe o aviso de saída.
- Três testes conjuntos aprovados (12 e 13 cenários, isolamento do link).

Dois defeitos corrigidos:
1. Retirada/balcão com Pix antecipado: a loja bloqueava, mas a tela dizia só "tente novamente" e prometia registrar o pagamento. Agora mostra o motivo e desativa o botão.
2. Só na homologação: saída, falha e conclusão feitas pela conta de teste não chegavam ao Site sem um botão em "Retornos à loja". Agora o envio é automático, pela mesma permissão restrita. Em produção nada muda.

Observação para o Site: um `order.updated` que chega antes do `order.created` é recusado (400) e fica para nova tentativa; só apareceu aceitando o pedido menos de 1 s depois de criado, e a homologação não tem agendador para repetir.

Contra o Site 0769ba27 (publicação da 1087791), os três testes conjuntos foram repetidos e passaram.

Diferença entre a homologação e a produção no envio Entregas → Site: a fila, a reconciliação e os eventos assinados são os mesmos; muda quem dispara. Na produção, saída e conclusão são disparadas na hora pela conta do dono e o restante pelo agendador externo. Na homologação, sem agendador, a conta de teste dispara logo após cada gravação. A homologação não prova o disparo pelo agendador nem a repetição automática de envio que falhou.
