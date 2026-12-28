# Guardian R16 — Entregas (28/12/2026)

Candidata anterior `9aa9b09d`: parecer Muse HOLD. Engenharia segue na PR #33. Sem merge, produção, BOT ou mensagens reais.

| Item | Causa encontrada | O que mudou | Evidência | Falta |
|---|---|---|---|---|
| E01 emissão de link | Na HML, núcleo e acesso do cliente (`DFL_TRACKING_GATE1_ACTIVE`, `..._CUSTOMER_ACCESS_CERTIFIED`) estavam desligados desde a fase de ponte ("clientes OFF") | Ligados só no projeto HML em 28/12; `/hml` passa a dizer a causa do bloqueio | `test-hml-tracking-gate`, `test-d05-reusable-link` (gerar, reutilizar, revogar, encerrar) | Gerar e abrir um link na HML publicada com login |
| E02 ensaio D05 | A mesma causa (botão travado) | O servidor recusa ligar sem emissão possível, sem gravar nada | `test-hml-tracking-gate` | Ensaio com login e Site publicado |
| E03 bilateral | Dependência externa: login na HML e publicação do Site com o R16 dele | Coordenação enviada ao executor do Site | — | D01–D05 entre os dois ambientes |
| E04 contadores | Sem divergência nos cenários testados | Nenhuma regra alterada | `test-r16-counter-authority`: 1.920 recortes de dia, 4.410 pedidos; dias somam o período; canal do Ligeiro = Relatórios | Conferência humana na HML |
| E05 Ligeiro | Telefone com traço, "cocacola" e nome da plataforma não achavam nada | Corrigido | `test-r16-search` | — |
| E06 importação | "ID do pedido:", "ID:", "Pedido nº", plataforma depois do número e número acima do canal | Corrigido, sem partir pedido | `test-r16-import-identity` | Número de 13 dígitos sem rótulo segue sem virar número do pedido |
| E07 caixa | Tipo de entrega cortado em 320 px | Corrigido; abertura e escolha manual certificadas | laboratório | Capturas do Muse |
| E08 rotas | Sem defeito novo | — | laboratório: nenhuma, uma e várias rotas | — |
