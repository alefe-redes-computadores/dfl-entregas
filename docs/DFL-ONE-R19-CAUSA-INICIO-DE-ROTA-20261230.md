# R19 — causa do "A rota foi atualizada" (30/12/2026, PR #33)

Mandato: Guardian R19 "Extraordinary Causal Convergence". Candidata reprovada: `185799899497`, APK 768.

## Causa confirmada

A tela de conferência carrega os pedidos uma vez (não há escuta em tempo real de rotas e entregas). Enquanto ela
está aberta, o Site grava andamento no próprio documento do pedido (`site_order_status`, linha do tempo,
`updated_at`, etc.), por exemplo quando a cozinha marca "Pronto". Ao tocar em "Iniciar rota", a conferência só
tolerava mudança de `updated_at`; qualquer campo de aviso virava conflito, exibia a mensagem e desmarcava a
conferência. A reinserção tinha a mesma fragilidade (`assertRemoteDeliveryTransition` e revisão esperada).

Reproduzido em laboratório com o Site `4f6d169c05f0`: conferência aberta, Site marca "Pronto", toque em
"Iniciar rota" → mesma mensagem.

## Por que os testes passavam

Os roteiros de laboratório recarregavam a página antes de cada ação, então a fotografia da tela nunca ficava
atrás do Site. As baterias testavam as funções sem uma gravação do Site entre a conferência e o toque.

## Hipóteses descartadas

- Busca incremental desatualizada: a releitura já atualizava os dados; o conflito era de comparação.
- Outro aparelho ou retentativa duplicada: reproduzido com um único aparelho e uma única gravação do Site.
- Ordem dos campos em `composition`/`detailsItems`: não foi necessária para reproduzir (não comprovada).

## Correção

- `lib/operation/remoteOperationGuards.ts`: `observedWithSiteNotices` e `revisionAfterSiteNotices`, autoridade
  única para saída, reinserção, mover parada e encaixe pela Caixa de Entrada. Só vale quando a diferença é
  exclusivamente aviso do Site. Valor, pagamento, itens, endereço, rota, baixa, cancelamento, recusa e
  encerramento no Site continuam recusando. A proteção de concorrência não foi removida nem silenciada.
- `lib/operation/route-departure-readiness.ts`, `store/useAppStore.ts`: usam essa regra.
- `lib/integration/client/routeKick.ts` (só homologação): dois envios simultâneos ao Site geravam o aviso falso
  "Site ainda precisa sincronizar a rota"; agora tenta de novo antes de avisar.

Regressão: `scripts/test-r19-site-notice-departure.cjs` (falha sem a correção, passa com ela).

## Home em data futura

`lib/operation/opening.ts`: programação do dia consultado e próxima abertura contada dessa data, com exceções
do calendário. Desenho 01 preservado no dia de hoje; em data futura as setas de data continuam visíveis.
Teste: `scripts/test-r19-future-opening.cjs`.

## Meteorologia

Sem reconstrução. Cenários novos em `scripts/test-one-weather.cjs`: cache de 20 min, atualização, fornecedor
fora (última leitura marcada como antiga), expiração em 3 h e recuperação.

## Certificação em laboratório (emuladores; não é homologação hospedada)

Saída, retorno e reinserção com o Site gravando durante a tela; retentativa sem taxa e com taxa; encerramento
sem entrega com a tela do cliente antiga (aceite recusado, sem cobrança); Pix confirmado no Entregas e no Site;
reenvio de avisos depois de queda do Entregas, sem duplicar. Conclusão de entrega e perda de conexão seguem
cobertas pela bateria e pela certificação anterior do mesmo dia.

## Pendências e retomada

1. Publicar a candidata só na homologação e conferir `/api/system/release`; gerar o APK do mesmo código.
2. Homologação hospedada e no aparelho (Muse/dono): repetir "Pronto no Site com a conferência aberta".
3. Para o Site (outro executor): depois do encerramento sem entrega, a tela antiga do cliente responde com
   "Não consegui confirmar o envio"; só ao recarregar a oferta some.
4. Produção: sem publicação nem merge sem autorização do dono.

## Fechamento (30/12, depois da primeira publicação)

Jornadas repetidas em laboratório com o Site 4f6d169c05f0, pelas quais surgiram mais dois defeitos, corrigidos e cobertos por `scripts/test-r19-completion-label.cjs`:

- Baixa ainda salvando (sem internet) exibia "Desfazendo conclusão…" no botão. Agora "Salvando…"; "Desfazendo" só ao desfazer.
- A conferência mostrava "A rota foi atualizada. Reabra a conferência…" por um instante sobre a gravação da própria saída. O aviso agora vale só para mudança vinda de fora.

Certificado em laboratório: saída com andamento do Site chegando; falha, reinserção e nova saída; conclusão com internet e sem internet com reconexão; mudança por outro aparelho (avisa, não sai, nova tentativa funciona); saída sem internet (não grava, nova tentativa funciona). Bateria: 532 suítes. Não houve produção; faltam homologação hospedada e no aparelho.

O SHA publicado é conferido em `/api/system/release`; o APK é o da compilação disparada sobre ele.
