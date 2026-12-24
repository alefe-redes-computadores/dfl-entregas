# Scripts antigos fora do gate: classificação dos 36 que falhavam (24/12/2026)

Scripts em `scripts/` que não fazem parte de `scripts/pre-apk.cjs`. Falhavam igual antes e depois do trabalho
de 24/12. Nenhum foi apagado nem teve verificação afrouxada.

## Defeito funcional encontrado

Nenhum. A conferência dos 28 obsoletos foi por busca no código atual, comportamento por comportamento; não
foram exercitados um a um na tela.

## Simulação incompleta, corrigida (passam agora)

- `test-dfl-msg-m7-entregas`, `test-ent-r71-consistencia`: faltava módulo simulado (`siteFetch`, `return-to-store`).

## Dependem do ambiente (2 passam com o repositório do Site ao lado)

- `test-dfl-msg-m2-handshake` (simulação também corrigida) e `verify-site-inbound-v56-3-r1`: leem
  `/root/projects/da-familia-lanches-v2`. Passaram com o checkout do Site ligado nesse caminho.
- `audit-stock-safe-presentation-v24-8-r5-3-1`, `audit-stock-semantics-v24-8-r2`, `audit-stock-semantics-v24-8-r5`,
  `audit-v24-8-r4a`: auditorias sobre dados reais; exigem credencial administrativa ou pasta do aparelho. Não rodadas.

## Obsoletos: procuram texto ou estrutura que foi substituída (28)

| Script | O que procura | O que vale hoje |
|---|---|---|
| test-dfl-msg-m4-entregas, m8 | retorno e entrada "Central de Mensageria 360°" em Mais | Mensageria dentro de "Comunicação com clientes" |
| test-entregas-r44-status | expressão antiga do rótulo do Site | `siteStatusLabel` nos detalhes da entrega |
| test-r68-fix1-duplicate | chamada antiga de criação | criação com reserva contra duplicidade |
| test-v112-r82-r3-compat, r4-contracts | classes da marca de origem | trilho `data-dfl-origin-rail` |
| verify-alta-final-v5, alta-operacional-v4 | trechos antigos de recorrência, ordem e avisos | `customer-recurrence`, ordem protegida da rota, `notifications` |
| verify-final-discharge-v1, v2 | textos da caixa de entrada, compra e Loja | textos atuais; Loja mostra o estado do expediente |
| verify-intelligence-routes-v2 | subtítulo das ferramentas da rota | painel "Ferramentas da rota" |
| verify-pre-apk-core | `<ShiftBriefing />` sem propriedades | componente presente com propriedades |
| verify-release-candidate-v8d | variável antiga da caixa | rascunho `inboxDraft` na Nova |
| verify-stock-* (brain-v5b, commercial-v51, final, final-polish-v1, super-v6, v7, v8, v9-final, v10, v11c) | classes e textos do estoque anterior | quantidade comercial normalizada, embalagens e rascunho atuais |
| verify-toast-android-safe-top-v24-3 | 2 avisos empilhados | 1 aviso por vez, no topo |
| verify-v112-r70-site-food99-closeout | forma antiga da transação | `assertSiteRouteAllocation` na transação |
| verify-v112-r73-route-rescue | urgência travada (`order_locked`) | urgência protegida por `is_urgent` |
| audit-r73-360 | nome antigo do contexto de primeira parada | `manualDepartureStopContext` |
| audit-v111-r67-prepublish | exige ramo `main` e um commit antigo | inventário de uma versão encerrada |
