# ONE — Premium Design DNA e conformidade transversal (DFL Entregas)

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
| Início / Rotas (paradas, ferramentas, conferência) | DV31–DV40, DV08–DV23 | EM CORREÇÃO — feito: ONE CHECKLIST sem competição visual, indicadores, calculadora recolhida (`0c949961`); fila de ações compacta (`fc787441`); baixa contextual ao estado da rota (`d2226a3e`). cartão de paradas: toque abre/recolhe os detalhes, botões visíveis de Detalhes e Minimizar removidos com alternativa acessível (teclado e leitor de tela) além do gesto, fixação como indicador contextual, setas e fixar consolidados em Ferramentas, fila compacta cabe numa linha, seletor Compacto/Detalhado removido do resumo da rota (DV08, DV09, DV10, DV14, DV16; capturas renderizadas; contratos legados atualizados com asserções equivalentes). Falta: hierarquia fina do cartão (DV15, DV17, DV18), invalidação por item do checklist (DV35, exige assinatura por item), DV37–DV39 não auditados. |
| Pedidos e mensageria por pedido | DV01–DV07 | PENDENTE — não iniciado nesta frente. |
| Notificações (Avisos / Atividade / Preferências) | DV24–DV30 | EM CORREÇÃO — feito: estado vazio premium e controles compactos (`81f383b6`). Falta: aba Preferências não revisada; continuidade com histórico persistente não verificada com dados reais. |
| Cadastro e edição de pedido | DV47–DV54 | EM CORREÇÃO — feito: configurações avançadas em um só bloco (`a7328c9f`), rótulo redundante de rota removido (`172cbadf`). Falta: busca e vinculação de clientes, leitor inteligente compacto, pagamentos/resumo, tela de edição. |
| Clientes | DV59–DV62 | EM CORREÇÃO — só os raios padronizados (`d5a56560`); captura conferida, demais itens não auditados. |
| Estoque (filtros, indicadores, conferência) | DV55–DV58 | EM CORREÇÃO — feito: busca fixa sem moldura e ação compacta (`a94324d9`), botão de salvar compra (`ae2f74cd`). Falta: indicadores e conferência não auditados. |
| Design system global (espaçamento, cabeçalhos, contraste) | DV41–DV46 | EM CORREÇÃO — feito: causa raiz do espaço sob cabeçalhos (12px + 20px → 0 + 16px, `375c2767`), botões primários e componentes `components/ui/premium`, raios em escala única (`d5a56560`; 18px e 23px mantidos por testes de contrato). Falta: adoção de PremiumCard/SectionHeader/StatusPill nas superfícies, remoção das rodadas `dfl-r*` do CSS, validação de contraste. |
| Busca 360, Minha Loja, Mais | DV63–DV65, HL66 | PENDENTE — apenas capturas de Minha Loja e Mais; nenhuma correção. |
| Relatórios, comunicação, administração, diagnósticos, diálogos | Não auditado | EM CORREÇÃO — imagens geradas: cartão de conferência com acentuação corrigida (`a5e14c10`) e cartão de ganhos do motoboy renderizados em Chromium com dados fictícios; imagem de acerto, rota unificada e mensagens ao cliente (Guardian) não verificadas. |

HL66 (Minha Loja): duplicidade de representação dos pedidos do Site na área Loja. Investigação de origem pendente. Não excluir registros nem alterar contratos de persistência para mascarar redundância visual.

## 7. Preservação

Preservar sem regressão: PR #33, correções P0 de cadastro, configuração produtiva (Epoch1, FIN01, origem), assinatura do APK, proteções permanentes, centralidade de notificações, Busca 360, Minha Loja (estrutura), inteligência de clientes e organização do menu Mais.

## 8. Convergência ONE (21/12/2026)
As correções Claude acima são preservadas e cumulativas. Em ONE: modo geral Compacto/Detalhado retirado; controles individuais com ícone e estado acessível; M05 entrada nova de estoque sem filtro restritivo/busca silenciosa e restauração por retorno explícito; M06/HL66 histórico do Site movido para o único núcleo de pedidos Site, sem exclusão de registros; M04 informações dos pedidos, bebidas, dinheiro e iFood em disclosure contextual de uma única conferência, mantendo pendências críticas abertas; M07 imagem de saída usa agregação canônica de bebidas, formas de cobrança e linguagem de acerto sem declarar quitação pela prévia. Capturas sintéticas em 320/390/768, CI 50802261771 e artefato 17438497419; nova correção de nome ausente e estado pendente em revisão posterior. DV35 (invalidação seletiva persistente da conferência de rota), restantes DV/HL, imagens de acerto e roteiros, mensagens automáticas e homologação física ainda requerem validação. Não equivale a PREMIUM DESIGN GATE terminal.
