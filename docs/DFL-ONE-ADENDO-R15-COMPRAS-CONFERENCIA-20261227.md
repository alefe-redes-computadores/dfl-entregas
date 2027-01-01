# Guardian R15 — Compras e conferência (CP01–CP12)

Adendo cumulativo enviado pelo proprietário em 27/12/2026. Desenhos (piso mínimo) em `docs/prototipos/gold-compras-e-conferencia/`.
Não substitui determinações anteriores (inclusive retentativas D01–D05 e integração BOT).

| ID | Determinação | Estado |
|---|---|---|
| CP01 | Conferência compacta, com edição diretamente na lista | implementado aguardando certificação |
| CP02 | Busca, filtros e progresso real da conferência | implementado aguardando certificação |
| CP03 | Diferenciar contagem zero de item não conferido | implementado aguardando certificação |
| CP04 | Revisão final concentrada nas divergências | implementado aguardando certificação |
| CP05 | Preservação automática dos rascunhos | implementado aguardando certificação |
| CP06 | Modo compra como cesta operacional | implementado aguardando certificação |
| CP07 | Produtos recolhidos por padrão, expansão individual | implementado aguardando certificação |
| CP08 | Total e ação principal sempre acessíveis | implementado aguardando certificação |
| CP09 | Ligeiro como autoridade de apresentação da inteligência de preços | implementado aguardando certificação |
| CP10 | Comparações detalhadas e gráficos sob demanda | implementado aguardando certificação |
| CP11 | Comparação por unidades equivalentes, sem economias fictícias | implementado aguardando certificação |
| CP12 | Preservar regras financeiras, estoque, fornecedores e históricos | implementado aguardando certificação |

Regras do mandato: sem modos Compacto/Detalhado; sem motor de cálculo paralelo; ausência de histórico não é ausência de economia; não comparar embalagens incompatíveis; certificar com 1, 5, 20 e 50 produtos (divergências, zeros, alteração concorrente, recuperação de rascunho, duplicidade).

## Evidência (27/12/2026, `e7edde8a`)

- PRE-APK: 507 suítes. CI completo verde, incluindo o laboratório em navegador.
- Conferência com 1, 5, 20 e 50 produtos (320 e 412 px): zero conta como contado, vazio não; rascunho recuperado; só o divergente pede motivo; botão de revisão visível sem rolar.
- Compra: painel do Ligeiro e comparação sob demanda exercitados com histórico sintético.
- Sem certificação em aparelho físico. "Responsável pela compra" segue como seletor próprio abaixo da análise; alterações concorrentes e duplicidade seguem cobertas pelos testes de operação existentes, sem cenário novo no navegador.

27/12, ajuste ao desenho 04: título "Ligeiro · Inteligência de compras", bloco "Minha sugestão" e total somente na barra fixa (CP08/CP09).
