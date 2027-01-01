# E01 GOLD R2 — roteiro de homologação física

Candidato: HEAD do branch `claude/epic-fermat-is4y8s`. Gates do dono: assinatura do APK, homologação, merge, publicação.
Evidência técnica: `tsc --noEmit` limpo; 265 testes de contrato `scripts/test-*.cjs` com o **mesmo conjunto de 27 falhas** do baseline `d36a878` (nenhuma regressão; 13 delas exigem emulador Firebase e as demais já falhavam antes das mudanças); testes novos: `relationship-notes`, `address-street-names`, `preparation-checklist` (todos OK, `npx tsx scripts/tests/<nome>.test.ts`). Telas inspecionadas em 390px contra emulador Firebase local.

## Roteiro (aparelho real, 1 passada)
1. **Observações (EN02/EN24):** cliente com 2 endereços. Registrar nota no endereço A, abrir pedido para o endereço B → nota de A não aparece. Voltar a A → aparece. Recarregar o app → persiste.
2. **Detalhes (EN14):** abrir um pedido; alternar Pedido/Cliente/Mensagens; barra inferior Contato/Destino/Editar/Mais (Mais: mensagens, cliente, copiar endereço). Teclado aberto não cobre a barra.
3. **Pix (EN12/13):** pedido Pix pendente → cartão âmbar com valor; "Conferir pagamento" na central de alertas leva ao mesmo pedido; confirmar → alerta some, cartão fica verde. Chave copiada não marca pago.
4. **Alertas:** aba Ações mostra só pendências reais; "Atividade recente" mostra saída/conclusão real de rota.
5. **Cartão da parada (D02):** rótulos Fixar/Copiar/Mapa/Contato/Editar/Detalhes; Compacto/Detalhado por rota (persiste ao reabrir). Parada com 2 pedidos não mostra Mapa (esperado).
6. **Preparo (D05):** pedido pré-saída: marcar itens, progresso n/N persiste após recarregar; Iniciar preparo / Marcar pronto seguem iguais; itens travam após pronto.
7. **Rota nova (EN21):** preencher nome/motoboy/troco, sair e voltar na mesma sessão → rascunho restaurado; salvar → rascunho limpo.
8. **Endereços:** cliente em "Av. Brasil, 250" aparece completo em cartão e detalhes.
9. **Saída de rota (EN07):** confirmar checklist e iniciar rota na primeira tentativa; repetir com rede lenta/duplo toque (não pode duplicar saída).
10. **Caixa (EN20):** troco inicial 5, pedido 50, recebido 100 → "Faltam R$ 45,00 em espécie".

## Evidências automatizadas adicionais
Testes novos: `manual-order-number`, `message-user-states`, `report-periods`. Cenários de emulador: `scripts/emulator-e2e/README.md` (EN01, EN07 concorrente, EN10 duplo toque).

## Pendências conhecidas (não são PASS)
- Estados reais de mensagem por pedido (entregue/enviada/aguardando/superada): dependem do contrato do Guardian — a aba mostra apenas o que o Entregas realmente audita.
- Abas 7/30 dias e distância na visão operacional: exigem dado multi-dia/rota medida; não simulados.
- EN01/EN06/EN07/EN10 (falhas de primeira tentativa, duplicidade): não reproduzidos; validar no passo 9 e em uso real.
- Reagrupamento visual do formulário de nova entrega (V02): rascunho e proteção de saída já existem; revisão estética depende da sua avaliação em aparelho.
- **Número do pedido manual nas mensagens (achado da frente de mensageria, 19/12):** `lib/integration/manualMessagingPolicy.ts` só envia `order_number` quando `delivery.order_id` existe; pedido manual sem número comercial chega ao worker sem número (cai em fragmento de UUID ou "PEDIDO DA LOJA"). Contrato/worker são do Guardian; não alterado aqui para não competir com a outra frente. Decisão do dono: (a) tornar o número obrigatório/gerado no Entregas para pedido manual, ou (b) o Guardian definir o fallback de exibição.

### Roteiro Supply (addendum 360 Gold)
Registrar compra São Jorge/pão e confirmar preço automático; alterar preço e comparar fornecedores; modo supermercado e retomar rascunho; criar coleta e abrir vínculo nos dois sentidos; receber e conferir saldo; repetir offline e após sincronizar; validar conceitos visuais. Bebidas: com saldo conhecido, efetivar pedido com Coca 1L → saldo −1; editar para 2 → −2; cancelar/reabrir → volta; repetir offline e após sincronizar (sem baixa dupla).

### APK de homologação (gerado em 19/12/2026)
- Workflow oficial `Build Android APK DFL Entregas` (run 50537938146), disparo manual no branch `claude/epic-fermat-is4y8s`, commit de origem `0a576a6e931533e6ebbf7152324c9719b9b1901b`.
- Artefato `DFL-Entregas-750-0a576a6e…` (versionCode 750; produção atual 749 → instala como atualização, preservando sessão e dados locais). Digest do zip do artefato: `sha256:4b7c680b250f6318d469ef1da5002cb1a810774c0213783e69bb73a8c661a9f7`. Disponível até 02/01/2027.
- Certificado: SHA-256 `23:EC:9C:8D:4D:15:3A:B0:F5:D9:9D:A3:E3:65:19:A5:1B:D1:D3:F1:16:35:7C:FC:EE:2C:7F:08:26:13:0C:FB`, idêntico ao do APK de produção (run de `main` d36a878); o workflow validou "keystore e APK são idênticos".
- Flags iguais às da produção e da homologação anterior: financial epoch1 = true, FIN01 = true, origem `https://dfl-entregas.vercel.app`. PRE-APK 391 suítes sem erro dentro do próprio build.
- Não é publicação: merge e publicação seguem condicionados a esta homologação física.
