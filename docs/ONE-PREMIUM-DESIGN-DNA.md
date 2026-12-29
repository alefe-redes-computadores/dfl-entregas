# ONE — Premium Design DNA e conformidade transversal (DFL Entregas)

> **Constituição permanente ONE (autoridade: Álefe, vigência permanente, todos os projetos e executores).** Fazer funcionar não é suficiente: excelência funcional, visual, inteligência contextual, integridade dos dados, performance, usabilidade e consistência transversal são critérios de conclusão equivalentes. Interface funcional porém ultrapassada, fragmentada ou desagradável permanece incompleta. O executor tem autonomia proativa para conceber e implementar soluções superiores, corrigir antipadrões equivalentes e registrar objetivamente problema, melhoria, justificativa e evidência visual, preservando reversibilidade e proteções permanentes. Não criar segunda engenharia estética, não duplicar auditorias nem laboratórios válidos; qualidade desde a primeira implementação com componentes canônicos. Este documento é a fonte única no repositório; consultar no início de cada sessão.

Autoridade: Álefe. Determinação: Guardian ONE. Complemento da engenharia vigente (PR #33).

## 1. Critério eliminatório

Design tem o mesmo peso de funcionamento. Não há compensação entre eles:

- Funciona, mas está visualmente inadequado: **não aprovado**.
- Está visualmente adequado, mas não funciona: **não aprovado**.

## 2. DNA visual extraído dos conceitos aprovados

Referência: `project_approved_mockups_batch*` (notas de memória) e os conceitos "ONE Design Language" e "Padrão ONE" da determinação.

| Dimensão | Padrão obrigatório |
|---|---|
| Fundo | Preto profundo (`#0a0a0b` a `#0f0f10`) |
| Superfície | Cinza-carvão discreto, sem contorno forte (`zinc-900`/`zinc-950` com borda `zinc-800/60`) |
| Seleção / pressionado | Cinza médio (`zinc-800`) |
| Texto | Branco quente (`zinc-100`), secundário `zinc-400`, terciário `zinc-500` |
| Ação primária | Âmbar dourado único (`amber-400`/`#e4b13b`) para a ação principal da tela |
| Ação secundária | Superfície neutra com ícone Lucide colorido por finalidade, sem contorno |
| Semântica | Sucesso `emerald`, atenção `amber`, informação `sky`, inteligência `violet`, falha `rose`, neutro `zinc` |
| Raio | Cartão `rounded-2xl`; controle `rounded-xl`; chip `rounded-full` |
| Densidade | Compacta: título de seção 12–13 px, corpo 13–14 px, ritmo vertical de 8/12/16 px |
| Tipografia | Hierarquia por tamanho e peso; negrito e caixa alta com moderação |
| Ícones | Lucide, tamanho 16–20 px, contextuais |
| Estados | Vazio, carregando, erro e confirmação com o mesmo acabamento da tela principal |

## 3. Componentes canônicos (alvo)

Nenhum destes existe hoje como componente compartilhado (ver §5). Devem ser criados em `components/ui/` e adotados progressivamente:

- `Button` (variantes: `primary`, `secondary`, `ghost`, `danger`; tamanhos `sm`/`md`/`lg`; estado desabilitado sólido).
- `Card` (variantes `flat`, `interactive`; sem cartão dentro de cartão).
- `SectionHeader` (título, contagem e ação opcional; espaçamento vertical padronizado).
- `Chip` / `StatusPill` (estado com semântica cromática).
- `Toolbar` (ferramentas agrupadas por finalidade; no máximo uma ação primária).
- `EmptyState`, `LoadingState`, `ErrorState`, `ConfirmState` (estados com acabamento completo).
- `ListRow` (linha de lista com ícone, texto e ação contextual).

## 4. Antipadrões eliminatórios

- Botões genéricos com aparência administrativa obsoleta.
- Cartões dentro de cartões sem necessidade.
- Excesso de bordas, blocos, títulos e subtítulos.
- Alternâncias redundantes de visualização.
- Informação técnica exposta sem necessidade (IDs, códigos internos).
- Ferramentas concorrentes (ex.: a mesma ação em três lugares).
- Conferências repetidas.
- Ação indisponível apresentada como executável.
- Espaço ocioso entre cabeçalho e conteúdo.
- Filtro restritivo ativado sem contexto ou preferência persistida.
- Funcionalidade moderna em componente visual legado.
- Tela funcional, porém visualmente inferior ao padrão aprovado.

## 5. Auditoria sistêmica (21/12/2026, HEAD `7a17204b`)

Medição no código, reproduzível com `grep` sobre `app/`, `components/` e `lib/`:

| Indicador | Resultado | Leitura |
|---|---|---|
| Componentes compartilhados de botão | **0** | Causa raiz: não há camada de componentes; cada tela recompõe o botão |
| Arquivos com estilo de botão âmbar inline (`bg-amber-500`/`bg-amber-400`/`bg-[#BE9C52]`) | **140** | Mesma ação primária com variações de cor, sombra e altura |
| Botões com `bg-zinc-800` inline | **5** | Cinza genérico que o padrão proíbe |
| Arquivos com `rounded-2xl` inline | **162** | Cartões sem componente `Card`; proporções divergentes |
| Rodadas de CSS específicas (`dfl-r*`) em `app/globals.css` | **5 rodadas** (52 linhas) | Correções isoladas por rodada, não por token |
| Arquivos com classes `dfl-r*` em TSX/TS | **8** | Acoplamento de estilo a rodadas de auditoria |

Conclusão: a causa é a ausência de um sistema de componentes e tokens compartilhados. Corrigir tela a tela recria o problema. A correção é migrar para os componentes canônicos da §3 e remover as rodadas de CSS, mantendo comportamento e contratos.

## 6. Matriz de conformidade (estado inicial)

Estados: **PENDENTE** (não auditado), **EM CORREÇÃO**, **CONFORME** (validado por captura real da candidata e comparação visual com o conceito aprovado). Verde de teste funcional **não** conta como conforme.

| Superfície | Achados (B753) | Estado |
|---|---|---|
| Início / Rotas (paradas, ferramentas, conferência) | DV31–DV40, DV08–DV23 | EM CORREÇÃO — feito: ONE CHECKLIST sem competição visual, indicadores, calculadora recolhida (`0c949961`); fila de ações compacta (`fc787441`); baixa contextual ao estado da rota (`d2226a3e`). cartão de paradas: toque abre/recolhe os detalhes, botões visíveis de Detalhes e Minimizar removidos com alternativa acessível (teclado e leitor de tela) além do gesto, fixação como indicador contextual, setas e fixar consolidados em Ferramentas, fila compacta cabe numa linha, seletor Compacto/Detalhado removido do resumo da rota (DV08, DV09, DV10, DV14, DV16; capturas renderizadas; contratos legados atualizados com asserções equivalentes). Número do pedido visível para Loja, Site e demais origens (DV15, DV17 parcial). DV18 (texto original recuperado): próximo passo só aparece quando informa algo (código iFood pendente, cobrança, Pix, problema do cartão); o genérico "Entregar e registrar a baixa" saiu. DV35: assinaturas por item da conferência (pedidos, bebidas, cartão, dinheiro, destinos); após alteração só os itens afetados voltam a pedir conferência, a saída segue autorizada só pela assinatura global (`scripts/test-dv35-departure-task-signatures.cjs`). Falta: refino de cor e borda (DV22). Ferramentas da rota auditadas por tema em captura renderizada (recolhidas por padrão, ação principal única "Conferir saída", painel compacto com Otimizar sequência, Enviar rota e Abrir trajeto, ordenação manual só no cartão): sem defeito visível; DV37–DV39 recuperados do histórico e atendidos na captura (sequência e ordenação no cartão da parada, prontidão recolhida, ferramentas em uma área compacta); a faixa segue EM CORREÇÃO até comparação com os desenhos aprovados. |
| Pedidos e mensageria por pedido | DV01–DV07 | EM CORREÇÃO — feito: aba Mensagens do pedido com consulta somente leitura (`OrderCommunicationPanel`): contadores reais por estado (Aguardando, Enviada, Entregue, Superada, Falha, Sem confirmação), uma linha por mensagem (finalidade, horário, estado), link para as evidências completas, e consentimento/destinatário/correção de telefone em bloco complementar recolhido. Sem contadores ou estados fabricados; estados e textos seguem o contrato do Guardian. Renderizado em 390px nos estados erro de consulta e sucesso (resposta simulada só no laboratório). Falta: comparação com o desenho aprovado; ações por mensagem (reenvio) dependem de contrato do Guardian ainda inexistente. |
| Notificações (Avisos / Atividade / Preferências) | DV24–DV30 | EM CORREÇÃO — feito: estado vazio premium e controles compactos (`81f383b6`). Falta: aba Preferências não revisada; continuidade com histórico persistente não verificada com dados reais. |
| Cadastro e edição de pedido | DV47–DV54 | EM CORREÇÃO — feito: configurações avançadas em um só bloco (`a7328c9f`), rótulo redundante de rota removido (`172cbadf`). Auditado em captura renderizada (390px, 2.715px de altura, antes 2.829px): busca e vinculação de clientes com identidade protegida, seções de destino e financeiro, pagamento dividido recolhido e ação principal única "Salvar entrega" sem defeito visível. Falta: acabamento do cartão de cupom/subsídio iFood (ícone com recuo e botão Adicionar pequeno), tela de edição de pedido não auditada, comparação com desenhos aprovados. |
| Clientes | DV59–DV62 | CONFORME (reconciliação R1) — raios padronizados (`d5a56560`); lista, indicadores, ranking, filtros e estado de cadastro indisponível conferidos em captura 390 px (`28da7681`) com estados vazios no componente canônico; contraste de texto medido sem valor abaixo de 4,5:1. Registro anterior "demais itens não auditados" estava desatualizado. |
| Estoque (filtros, indicadores, conferência) | DV55–DV58 | CONFORME (reconciliação R1) — busca fixa sem moldura e ação compacta (`a94324d9`), botão de salvar compra (`ae2f74cd`); indicadores, atalhos, Montar compra e Fechamento de estoque conferidos em captura 390 px (plural "itens" corrigido em `28da7681`); contraste medido sem valor abaixo de 4,5:1. Registro anterior "indicadores e conferência não auditados" estava desatualizado. |
| Design system global (espaçamento, cabeçalhos, contraste) | DV41–DV46 | CONFORME (reconciliação R1) — espaço sob cabeçalhos (`375c2767`), botões primários e `components/ui/premium`, raios em escala única (`d5a56560`), `PremiumEmptyState` nos estados vazios das telas de lista (lote `2ba7d458`); os blocos tracejados restantes são ações ou ramificações, não estados vazios. Contraste: texto secundário em zinc-500 (4,1:1) e zinc-600 (2,6:1) estava abaixo de AA; a paleta passou a 500 `#8b8b95` e 600 `#85858f` em `tailwind.config.ts` (app somente escuro) e a medição de todos os textos visíveis em Relatórios, Comunicação, Acessos, Diagnóstico, Saúde, Estoque, Clientes e Loja não encontra valor abaixo de 4,5:1. Regras `dfl-r*` de `app/globals.css` mantidas: protegem foco, acessibilidade e movimento reduzido. Adoção adicional de PremiumCard/SectionHeader/StatusPill é refatoração opcional sem defeito visível associado, fora do escopo. |
| Busca 360, Minha Loja, Mais | DV63–DV65, HL66 | EM CORREÇÃO — HL66 reproduzido no laboratório com dois pedidos fictícios do Site: os mesmos pedidos apareciam na lista fixa do cartão Pedidos do Site e em Pontos para conferir, e dois filtros se chamavam "Site". Corrigido: lista só na divulgação do cartão; filtros "Confirmar Site" e "Site sem rota". Nenhum registro excluído, nenhum contrato de persistência alterado. Busca 360 (vazia, com resultados e filtros) e Mais auditadas em captura renderizada 390 px, sem defeito visível: superfícies, hierarquia e ações conforme §8; Clientes, Estoque, Montar compra, Fechamento de estoque e Cadastrar pedido revisados no mesmo passe (plural "itens" e estado de cliente indisponível corrigidos, `28da7681`). |
| Relatórios, comunicação, administração, diagnósticos, diálogos | Sem desenho dedicado | CONFORME (reconciliação R1) — Relatórios, Comunicação com clientes, Acessos, Diagnóstico local e Saúde dos serviços conferidos em captura 390 px, hierarquia e ações conforme §8, contraste medido sem valor abaixo de 4,5:1; imagens geradas (conferência, ganhos do motoboy, acerto resumido/detalhado) e mensagens de rota ao motoboy (compacta e orientada) e modal Copiar para o motoboy já renderizados em Chromium com dados fictícios. Textos, políticas e envio de mensagens ao cliente seguem sob responsabilidade do Guardian ONE e não são verificados aqui. |

HL66 (Minha Loja): origem identificada como apresentação concorrente (lista permanente do cartão do Site + fila Pontos para conferir + rótulos de filtro iguais), não como registro duplicado. Dados não foram alterados. Se existirem documentos realmente duplicados no ambiente de produção, isso exige consulta aos dados reais, não verificada aqui.

DV37–DV39 (texto original recuperado do mandato): DV37 integrar organização manual e sequência à experiência das paradas; DV38 pré-rota e histórico em divulgação progressiva; DV39 otimização, compartilhamento e trajeto em uma área compacta de ferramentas. DV18 (texto original): exibir o próximo passo somente quando trouxer informação operacional útil.

### 6.1 Registro de melhorias (21/12/2026)

| Superfície | Problema | Melhoria | Justificativa / evidência |
|---|---|---|---|
| Cartão de parada expandido | Cartões aninhados, "Cobrar na entrega" e "Receber o pagamento" redundantes, Maps/Waze largos, muitas bordas, traço "—" para origem desconhecida | Pagamento único com valor, Maps/Waze baixos sem borda, tiles Pedido/Contato/Editar/Copiar sem borda, "Mais ferramentas" recolhido, ação principal única, ícone de interrogação na origem desconhecida | Cartão expandido de ~700px para ~420px (captura 390px); pré-APK 392 suítes |
| Imagem do acerto ao motoboy | Seis seções fixas, campos zerados, avisos de auditoria, paginação artificial | Imagem única de altura dinâmica: valor líquido, tiles, composição, conferência de caixa, rodapé; detalhada acrescenta rotas e paradas; paginação só por limite de memória; acerto registrado usa só valores gravados | Capturas resumida/detalhada/registrada; contratos legados atualizados por asserção equivalente |
| Recibo interno do acerto | Lista plana de linhas e vários cartões | Cabeçalho com avatar, valor líquido, seções recolhíveis (Composição, Conferência de caixa, Rotas e serviços, Integridade) e botão "Consultar informações de rotas"; quitação registrada não é tratada como transferência bancária | Captura 390px; histórico não recalculado |

## 8. Referências aprovadas e critérios de aceitação (Guardian ONE)

Parâmetro permanente de avaliação (21/12/2026). Não são telas a copiar: são a linguagem a aplicar em qualquer interface.

- **Superfícies:** fundo `#0C1012`, superfície `#191E20`, elevado `#242B2E`. Valores são referência; não substituem tokens existentes adequados.
- **Semântica de cor:** sucesso (confirmação/conclusão, verde), informação (contexto/navegação, azul), atenção (pendência/decisão, âmbar), erro (falha/ação destrutiva, vermelho), neutro (informação secundária, cinza).
- **Hierarquia de ações:** principal (âmbar cheio, uma por contexto), secundária (contorno), contextual (link com chevron).
- **Composição ONE vs inadequada:** cabeçalho com nome, valor, identificação e endereço; estado em uma linha com ícone; fileira de ações-tile (Pedido, Cliente, Editar) e uma ação principal. Inadequado: cartões aninhados, botões de texto repetidos para cada consulta, rótulos redundantes.
- **Imagem do acerto ao motoboy (resumida):** marca da loja, "Acerto da diária", nome, data, cartão verde com valor e "Quitação registrada", tiles Rota/Visitas, conferência de caixa (Recebido, Troco, Devolvido à loja), "Obrigado pelo trabalho!". **Detalhada ("Demonstrativo da diária"):** acrescenta composição (diária bruta, adiantamentos, total líquido), conferência confirmada pelo operador, atividade do dia e a nota "Quitação declarada pelo operador. Sem confirmação bancária automática."
- **Recibo interno:** seletor de dia, avatar + nome + "1 rota · 2 visitas", cartão verde com total líquido, "Quitação registrada" e diária bruta/adiantamentos, seções recolhíveis com ícone e resumo (Composição, Conferência de caixa, Rotas e serviços, Detalhes do registro), link "Consultar rotas", Copiar texto e Compartilhar lado a lado.
- **Cartão de parada:** ver §6.1.

Critério de aceitação: a candidata é comparada visualmente com estas referências antes de ir à certificação; diferença estrutural não justificada é defeito.

### 8.1 Referências de 29/12/2026 (A03)

| Desenho | Situação | Implementação |
|---|---|---|
| V01 Início com a loja fechada | aprovado | `components/home/BeforeOpening.tsx` |
| V02 Unificação guiada | aprovado | `components/customers/DuplicateGuide.tsx` |
| V03 Impedimento contextual | aprovado | idem |
| V04–V06 Prévia, conclusão e central | aguardam aprovação visual do proprietário | guia e `app/clientes/duplicados/page.tsx` seguem os mesmos princípios |
| V07 Comparação relacional | aguarda aprovação visual | os fatos relacionais (pedidos, endereços, último pedido, vínculo) já aparecem na composição V02 |

Famílias de certificação e onde são verificadas: Q01 e Q05 em `scripts/test-one-quality-gates.cjs`; Q02 e Q03 no laboratório de navegador `scripts/test-r85-browser-lab.cjs` (capturas, sem comparação automática de pixels: a conferência com o desenho é visual); Q04 no emulador `scripts/test-customer-identity-360-emulator.cjs`; Q06 nos testes do Ligeiro; Q07 em medição comparativa (A02, pendente); Q08 pela suíte completa `scripts/pre-apk.cjs`; Q09 (tela nova sem cobertura), Q10 (regressões plantadas), Q11 (gate, CI e instruções continuam ligados) em `scripts/test-one-quality-gates.cjs`; Q12 em `docs/ONE-CONTINUIDADE.md`.

Limitações conhecidas em 29/12: telas marcadas `sem-certificacao-visual` em `scripts/lib/quality-coverage.json`; sem comparação automática de imagem; sem gate de desempenho.

Topo de tela com voltar (29/12, R19): sempre `components/layout/PageHeader` (título, contexto, ações e busca opcional); o gate reprova botão de voltar montado à mão.

Piso de letra (29/12, R19): nenhum texto abaixo de 11px; o gate reprova qualquer novo. Fatos de uma entidade usam `PremiumFacts` (colunas separadas por linha, sem caixa dentro de caixa). As telas sem captura própria são abertas e medidas pela varredura do laboratório (transbordo e tamanho de letra); isso não equivale a comparação com desenho.

## 9. Composição, densidade e inteligência contextual (22/12/2026)

- **Listas:** sem fileira de etiquetas. Nome e valor na primeira linha; identificação e situação financeira; endereço; rota/entregador; rodapé com estado em texto colorido e chevron.
- **Cabeçalho e busca:** `PageHeader` numa linha a partir de 320px; busca e filtro na mesma linha; uma só entrada de busca por tela. Recuo lateral único (o do shell).
- **Contadores e painéis:** contagem só quando há recorte; painel inteiramente zerado não aparece; bloco sem dado não ocupa a tela para dizer que não há dado.
- **Método sob demanda:** explicação de cálculo, cobertura e diagnóstico ficam em "Como ler"/detalhes; a descoberta vem primeiro.
- **Ligeiro:** um sinal por tela e, na rota, por fase (montagem: troco e cobranças; na rua: próxima parada; conclusão: recebimento a conferir). Entrega concluída nunca equivale a pagamento.
- **Sem rolagem lateral não basta:** o laboratório reprova dinheiro quebrado em duas linhas, ação de cabeçalho em segunda linha e último item sob a barra inferior (`assertLayoutConformance`).

Testes: protegem finalidade, não aparência — regra canônica em `AGENTS.md` (Governança de testes); contratos reutilizáveis em `scripts/lib/design-contracts.cjs`.

## 10. DE05–DE07 · Início, dinheiro e rotas (22/12/2026)

Referências do Guardian enviadas pelo proprietário. Valores e estados ilustrados não são regra financeira nem operacional.

- **DE05, início inteligente:** a operação do dia em indicadores integrados; cada atenção tem nome e caminho ("Faltam R$ X de troco"), nunca só "N atenção". Equipe em seletor compacto. Desempenho leva aos relatórios.
- **DE06, dinheiro contextual:** superfície única; fundo, a receber, troco e retorno mostram a própria conta. Insuficiência de troco é previsão a conferir, nunca Pix confirmado. "Previsto" sempre dito.
- **DE07, rota integrada:** o cartão recolhido diz estado, quantidade, total e o que conferir; o Ligeiro vive dentro do componente, sem painel ao lado.
- Transversal: linhas e espaço no lugar de caixa dentro de caixa; uma ação principal proporcional; detalhe sob demanda.

## 11. DE08 · Identidade comercial dos pedidos (22/12/2026)

Abaixo do nome, o número comercial do canal (Loja, WhatsApp, Site, iFood, Keeta, 99Food), na linha já existente do cartão. ID técnico e código de confirmação são outros dados e nunca ocupam o lugar do número; sem número registrado, nada é inventado. Vale para todo cartão equivalente.

## 12. DE09–DE15 · Arquitetura contextual da Home (23/12/2026)

Princípios, não desenhos a copiar. Anti-congelamento: questionar a estrutura, não só decorá-la (ver AGENTS.md).

- DE09: o acordeão da rota diz o que importa na fase (montagem: pendência e saída; entrega: progresso e próxima parada; finalizada: resultado).
- DE10: rota expandida é uma superfície contínua; pedidos separados por linha, sem cartões pesados dentro de cartão.
- DE11: desempenho na Home é resumo proporcional; detalhe sob demanda e nos Relatórios.
- DE12: histórico agrupado por motoboy, detalhe carregado sob demanda; rota finalizada não significa quitada.
- DE13: concluídos em lista limpa, ações ao abrir o registro.
- DE14: operação tranquila encolhe a Home; sem painel vazio nem assistente procurando o que dizer.
- DE15: origem, modalidade, estado operacional e situação financeira são dimensões independentes. A identidade comercial (`DeliveryOriginBadge`) e o número do pedido não mudam quando o pedido é concluído.

## 13. Ligeiro · identidade única (23/12/2026)

Selo (ícone de raio) e nome sempre iguais, em três formas de `components/assistant/LigeiroNote.tsx`: prioritária (primeira decisão da tela), contextual (acompanha uma seção) e compacta (dentro do componente que já mostra o fato). Cada uma traz diagnóstico e ação. A cor do selo diz a área; a urgência fica na ação. Nunca "Ligeiro ·" seguido de texto colorido; não repetir o que outra superfície já diz; nem toda leitura vira cartão.

Alerta só onde há o que resolver: contagens, situação e canal são texto neutro, sem etiqueta com moldura.

## 14. Maturidade transversal (23/12/2026, determinação do proprietário)

A correção é feita na origem (tokens, estilos globais, componentes compartilhados), nunca por exceções tela a tela.

- **Fonte:** Figtree, hospedada no app, em telas e imagens geradas. Nomear fonte sem carregá-la é defeito: o aparelho cai na fonte do sistema e o laboratório mente.
- **Peso:** calibrado em `tailwind.config.ts` (`bold`=600, `black`=650). Título se destaca por tamanho e cor, não por negrito generalizado.
- **Bordas:** discretas por token; profundidade por superfície suave. Ligeiro contextual não tem contorno.
- **Refinar não é encolher:** preservar legibilidade, alvo de toque e densidade operacional.
- Vale para toda superfície, desenhada ou não: páginas, modais, menus, formulários, estados vazio/carregando/erro, navegação, imagens e mensagens. Elementos presentes e CI verde não certificam acabamento.

## 7. Preservação

Preservar sem regressão: PR #33, correções P0 de cadastro, configuração produtiva (Epoch1, FIN01, origem), assinatura do APK, proteções permanentes, centralidade de notificações, Busca 360, Minha Loja (estrutura), inteligência de clientes e organização do menu Mais.

## Mensagens e imagens compartilhadas (norma ONE, 21/12/2026)
- São parte da experiência: hierarquia, valor principal destacado, altura dinâmica, sem corte e sem campos zerados inúteis.
- **Prévia nunca declara quitado.** Saldo zero em prévia é "sem diferença a acertar", não quitação; só o acerto registrado usa "Acerto quitado". Registro do operador não é comprovante bancário. Protegido por `scripts/test-settlement-preview-never-settled.cjs`.
- Retentativas e automação de motoboys permanecem base futura; nenhum envio real é ativado.

## Convergência com a engenharia GPT (21/12/2026)
As correções Claude acima são preservadas e cumulativas. Em ONE: modo geral Compacto/Detalhado retirado; controles individuais com ícone e estado acessível; M05 entrada nova de estoque sem filtro restritivo/busca silenciosa e restauração por retorno explícito; M06/HL66 histórico do Site movido para o único núcleo de pedidos Site, sem exclusão de registros; M04 informações dos pedidos, bebidas, dinheiro e iFood em disclosure contextual de uma única conferência, mantendo pendências críticas abertas; M07 imagem de saída usa agregação canônica de bebidas, formas de cobrança e linguagem de acerto sem declarar quitação pela prévia. Capturas sintéticas em 320/390/768, CI 50802261771 e artefato 17438497419; nova correção de nome ausente e estado pendente em revisão posterior. DV35 (invalidação seletiva persistente da conferência de rota), restantes DV/HL, imagens de acerto e roteiros, mensagens automáticas e homologação física ainda requerem validação. Não equivale a PREMIUM DESIGN GATE terminal.

## Rastreabilidade desenho → implementação (22/12/2026)
| Desenho aprovado (Guardian) | Implementação | Diferença consciente |
|---|---|---|
| Acerto operacional: data, resultado, composição, caixa, fechamento, pagamento, ações | `app/motoboys/acerto/page.tsx` | Menu "⋮" do cabeçalho não implementado: não há ação para ele |
| Folha de compartilhamento (ONE SHARE) | `components/ui/premium/OneShare.tsx`, usada no acerto e no envio de rota ao motoboy | Cada tela mantém suas próprias opções |
| Conferir saída: indicadores integrados, lista sem caixas, revisão pendente junto da ação, ação com cadeado | `components/routes/RouteDepartureChecklist.tsx` | Itens que dependem de dinheiro, cartão ou iFood só aparecem quando a rota os exige |
| Maturidade transversal no painel: só o que tem conteúdo, histórico em lista | `app/page.tsx`, `ClosedRoutesSection.tsx`, `LazyClosedRouteCard.tsx`, `OperationalDatePicker.tsx` | Sem desenho específico; aplicação autônoma dos princípios |
