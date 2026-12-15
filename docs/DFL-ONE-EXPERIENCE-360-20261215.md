# ONE DFL EXPERIENCE — implementation candidate
Baseline B742 d74c6bd3d2ccf105b97cb9960cdcc1c5e2ea646f. Owner approved global standardization and REV A direction, with fidelity requirement. Existing financial rules, Epoch1, integrations, stores and mutation authorities are frozen.
## Scope and coverage
- RX01: shared route physical-stop filters (all/pending/completed), full totals and dispatch preserved, compact hierarchy and independent organization label.
- HX01: completed pickup/counter/external history, modality and outstanding-payment presentation filters, original channel badges, progressive window preserved.
- PX01: completed order no longer shows active route badge; safe reverse action; paid Pix note consolidated unless supporting proof/actions exist; communication links instead of unsupported tracking/receipt placeholders.
- CX01: ranking before directory; three preview rows plus explicit expansion; direct links and actual existing eligibility criteria; no fabricated period filter. Existing directory search/filter/session unchanged. Occurrence/review form and history use FilterSheet; category, state, factual reason, real linked order, owner-only transaction preserved.
- GX01: focused screen safe top remains reserved while scroll content is masked; root header unchanged. Shared fallback disclosure/checkbox/radio appearance, native semantics preserved; existing authored chevrons and custom hidden controls excluded.
- Reports: remove action-only header dead space; preserve period/model/tabs.
## Audit
Frozen tree contains 232 UI TSX/CSS files (app/components, excluding API); indexed searches found 43 UI files with summary, 22 with checkbox, 26 with dialog role. These are review candidates, not necessarily defects. scripts/test-one-experience.cjs scans all app/components TSX, reports actual occurrences with locations and checks core contracts. No claim of complete visual audit solely from static inventory. Review every occurrence including existing premium components and deliberate exceptions.
## Required remaining gates
PRE-APK + TS + isolated Chromium at 320/360/390/430, Android safe-area/keyboard and back stack, screenshots of all changed primary states compared against approved REV A and existing visual authorities. Extend browser tests for route filters incl multipedido, completed filters/payment independence, customer ranking and review dialog, no side effects on navigation; audit all legacy modals and report selectors. Remaining visual exceptions must be dispositioned individually; never call this terminal before evidence. No automatic merge/publish. No change to financial or infrastructure contracts. R2/VPS/HML operational caveats remain as certified previously.


### Segunda etapa — unificação e regressão
- Rota histórica recolhe pelo próprio cabeçalho, desmontando o accordion pesado; resumo operacional sem duplicação de contadores e sem modificar os grupos de parada.
- Período dos relatórios usa FilterSheet, com seleção acessível e sem mudança de semântica.
- Saúde apresenta A consultar e Verificar serviços; evidências técnicas continuam em detalhes sob demanda.
- Testes de contrato acompanham a nova projeção visual sem relaxar acesso ao universo, paginação, desmontagem ou contagem. Laboratório browser verifica filtros, posição da inteligência e gaveta de ocorrência sem registrar dados.

### Confronto direto com REV A — 15/12
Recuperado o HTML original de referência. Lacunas materiais identificadas e tratadas: período real e ranking completo com paginação, quarto indicador calculado pelo bucket de situação do relatório, estado local e acesso contextual a Saúde antes dos detalhes técnicos, eliminação de CTA redundante de saúde em comunicação. Ranking usa vínculos do índice existente, exclui cancelados apenas na projeção de ranking e utiliza data original de entrada para janelas delimitadas; não altera score, diretório ou dados. A consulta de saúde continua sendo fonte independente. Capturas e homologação física continuam obrigatórias; não confundir comparação de contratos com paridade pixel a pixel.

### Homologação física — origem oficial restrita
O proprietário verificou HTTP 200 em dfl-entregas.vercel.app e HTTP 302 nos dois aliases protegidos. A candidata a00295ce altera apresentação, sem delta de APIs, regras, mutações ou integrações. Permitir exclusivamente o domínio oficial como origem explícita do APK candidato, apenas em workflow_dispatch de branch não produtiva com Epoch1 e FIN01 simultaneamente true. Preservar origem alternativa previamente permitida, todos os gates de assinatura e bloqueio de publicação de branches. Teste executa a expressão real em 16 cenários. A homologação utiliza dados produtivos: priorizar leitura, navegação e filtros; nenhuma criação fictícia, replay ou disparo comercial. O laboratório anterior certifica a implementação visual, não o novo commit de CI nem a instalação física.

### B744 — ressalva física final do proprietário
A homologação física indicou uma única ressalva explícita: o filtro Retiradas repete o contexto de pedidos concluídos. Substituir por origens comerciais presentes no universo (mesma identidade de DeliveryOriginBadge); ocultar a barra quando há somente uma origem; recebimentos a conferir são um recorte independente, com contagem contextual e recuperação de recorte vazio. Não inferir Cartão quando a forma não foi informada. Testes unitários com projeção real e fixtures mistas em Chromium; nenhuma mutação, contrato financeiro, API ou mudança de infraestrutura. O proprietário autorizou merge após correção e gates no SHA novo, mantendo a homologação B744 como baseline física e a alteração residual delimitada.
