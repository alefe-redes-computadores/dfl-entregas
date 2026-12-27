# Adendos do dono — 27/12/2026 (PR #33)

Texto integral, como enviado. Desenhos: `docs/prototipos/gold-relacional-e-endereco/` (e `gold-estoque-e-inteligencia/`). Os desenhos são régua mínima, não sugestão. Valores e nomes neles são ilustrativos.

ONE — DFL ENTREGAS | ABSOLUTE RELATIONAL & INTELLIGENCE MATURITY

ADENDO CUMULATIVO SOBERANO — PR #33

GO — CONTINUE UNTIL DONE.

Incorporar este mandato à engenharia em andamento, preservando integralmente os avanços anteriores.

Não abrir PR concorrente, não reiniciar trabalhos válidos e não substituir os desenhos GOLD aprovados por aproximações genéricas.

01 — PRESERVAÇÃO GOLD

Os Relatórios atualmente apresentados pelo proprietário constituem referência positiva de maturidade visual.

Preservar tipografia, hierarquia, gráficos compactos, mapa de calor, menu inferior, cores semânticas, Progressive Disclosure e identidade do Ligeiro.

Elevar as demais áreas ao mesmo padrão.

Os desenhos encaminhados pelo Guardian constituem régua mínima obrigatória de experiência.

02 — REGRESSÃO NA CONCLUSÃO DE PEDIDOS DO SITE

Investigar a regressão em que a primeira tentativa de concluir um pedido retorna erro e a segunda apresenta sucesso.

Rastrear cliente, servidor, persistência, sincronização, confirmação, transições de estado e integrações.

Determinar se a primeira operação já foi efetivada apesar do erro apresentado.

Garantir idempotência, ausência de efeitos duplicados e confirmação verdadeira.

Não mascarar a falha com retentativa silenciosa ou mensagem artificial de sucesso.

Preservar as determinações anteriores de pagamento direto automático na conclusão, responsabilidade das plataformas, dinheiro em posse do motoboy e recebimentos excepcionais.

03 — AUTORIDADE RELACIONAL DE CLIENTES

Investigar todos os caminhos de criação, importação, edição e resolução de clientes.

O proprietário identificou um caso concreto: Júnior César e Junin, com mesmo telefone e endereço, reconhecidos como possíveis duplicados pelo próprio aplicativo.

A inteligência precisa atuar antes da criação desnecessária de outro cadastro.

Implementar autoridade relacional compartilhada:

- Normalização consistente de telefones, nomes, acentos, espaços e variações conhecidas.
- Reutilização do identificador existente quando a identidade estiver inequivocamente estabelecida.
- Preservação do nome escolhido pelo proprietário.
- Registro de nomes alternativos quando apropriado.
- Revisão contextual em correspondências ambíguas.
- Possibilidade explícita de informar que se trata de outra pessoa.
- Proteção contra fusão indevida de pessoas distintas que compartilham telefone ou endereço.

Proibir criação de clientes duplicados como efeito colateral de edição de endereço, correção de pedido, importação repetida ou falha de sincronização.

Investigar especificamente a criação de nomes com sufixos artificiais como “(2)”.

Não resolver identidade relacional mediante simples alteração textual do nome.

04 — AUTORIDADE RELACIONAL DE ENDEREÇOS

Implementar a experiência GOLD de reconhecimento, conferência e correção de endereços.

Consultar endereços conhecidos do cliente antes de considerar a criação de outro cadastro ou destino.

Identificar erros ortográficos, diferenças de abreviação, inconsistências de bairro, cidade e localização.

Quando houver endereço conhecido compatível, apresentar alternativa contextual.

Não substituir silenciosamente destinos ambíguos.

O proprietário possui autoridade sobre a correção e pode escolher:

1. Atualizar somente o pedido.
2. Atualizar pedido e endereço existente do cliente.
3. Adicionar outro endereço ao mesmo cliente.

Preservar identificadores, histórico, vínculos e integridade dos pedidos anteriores.

A correção deve alcançar os consumidores autorizados: rota, mapa, link de destino, mensagens, checklist, imagem e BOT.

Garantir paridade entre parada única e múltiplas paradas.

Não utilizar automaticamente o endereço principal quando o pedido possui outro destino confirmado.

05 — CENTRAL DE DUPLICIDADES

Investigar a inconsistência em que o aplicativo informa 25 possíveis duplicidades, mas apresenta somente um caso sem resolução clara.

Contador, listagem, paginação, filtros e ações devem compartilhar a mesma autoridade.

Distinguir duplicidade de cliente e duplicidade de endereço.

Aplicar integralmente o desenho GOLD de revisão relacional.

Permitir comparar registros, compreender a razão da correspondência, escolher cadastro principal, unificar, rejeitar correspondência ou revisar posteriormente.

Preservar pedidos, endereços, mensagens, observações, recebimentos, preferências e demais relacionamentos.

Operações de unificação devem ser auditáveis, idempotentes e protegidas contra perda de dados.

06 — COMPRAS LEGADAS E ESTOQUE

Investigar a existência de compras aguardando lançamento que não aparecem ao utilizar o filtro correspondente.

Pendências operacionais devem ser acessíveis independentemente do mês selecionado no histórico.

Distinguir compra integralmente pendente, parcialmente lançada, concluída e registro legado que exige revisão.

Impedir lançamento duplicado de estoque.

Aplicar os desenhos GOLD de central compacta de pendências e representação de produtos.

Corrigir deformação das imagens dos produtos quando existem compras ou quantidades aguardando conferência.

Preservar proporções, legibilidade e estabilidade de layout.

07 — INTELIGÊNCIA DE CLIENTES

Redesenhar estruturalmente a área conforme os desenhos GOLD.

Aproveitar os dados que o aplicativo já possui, reduzindo registros manuais desnecessários.

Identificar recorrência, frequência, preferências, histórico de pedidos, ocorrências de entrega e acontecimentos relevantes.

Distinguir fatos comprovados de inferências.

Retentativas não devem penalizar automaticamente o cliente: considerar responsabilidade, motivo e evidência.

Preservar os recebimentos excepcionais autorizados individualmente e seus controles já determinados.

Não transformar exceções comerciais raras em campos obrigatórios para todos os pedidos.

Não utilizar características pessoais sensíveis para pontuação ou decisões comerciais.

08 — LIGEIRO: INTELIGÊNCIA TRANSVERSAL

Auditar os mecanismos existentes antes de criar outros.

Evoluir a inteligência contextual de Clientes, Estoque, Compras, Despesas, Rotas, Motoboys, Pedidos, Minha Loja e Relatórios.

Exemplos: consumo acelerado, risco de falta, variação de preços, mudanças de demanda, horários de pico e ocorrências recorrentes.

Não codificar exemplos fixos.

Toda recomendação deve possuir fundamento verificável, período, cobertura suficiente, explicação natural e ação contextual.

Evitar falsa precisão, falsa confiança, dados inventados e processamento desnecessário.

09 — HOME ADAPTATIVA

Aplicar o desenho GOLD aprovado.

A Home deve permanecer útil mesmo quando não existem pedidos no dia.

Adaptar-se ao funcionamento real da loja:

- Antes da abertura.
- Operação em andamento.
- Encerramento.
- Dias sem funcionamento.

Apresentar pendências reais, preparação operacional e inteligência baseada em histórico quando houver dados suficientes.

Não criar alertas artificiais para preencher espaço.

10 — MATURIDADE VISUAL E SEMÂNTICA

Eliminar inconsistências entre áreas.

Revisar linguagem técnica, excesso de caixas, textos redundantes, hierarquia insuficiente, imagens deformadas, navegação, safe-area e sobreposição de elementos.

Utilizar os Relatórios como referência positiva.

Não regredir a identidade visual existente.

11 — GOLD FUTURE: METEOROLOGIA OPERACIONAL

Registrar na memória normativa do repositório a evolução futura de integração meteorológica com a Home e o Ligeiro.

Prever recomendações relacionadas à chuva, prazos, disponibilidade da equipe e planejamento operacional.

Não implementar integração externa nesta rodada nem consumir recursos destinados ao fechamento da candidata atual.

Nenhuma alteração automática de prazo, escala ou rota sem autorização e regras apropriadas.

12 — CERTIFICAÇÃO E HOMOLOGAÇÃO

Atualizar a matriz cumulativa de homologação do Muse.

Incluir evidências funcionais, visuais, relacionais, semânticas, inteligência e performance.

Testar casos inéditos, registros legados, importações repetidas, múltiplos endereços, concorrência, falhas, sincronização e preservação de histórico.

Validar temas claro e escuro e larguras suportadas.

Confrontar cada desenho GOLD com a tela real correspondente.

Registrar causas das regressões e instituir proteções executáveis permanentes em AGENTS.md e testes adequados.

Não enfraquecer testes para obter aprovação.

Concluir a engenharia autorizada de maneira contínua, sem aguardar intervenções desnecessárias.

Agrupar alterações em candidata cumulativa, evitando microdeploys.

Merge e produção permanecem condicionados à aprovação soberana do proprietário.

NÃO BASTA FUNCIONAR.
TEM QUE SER BONITO, INTELIGENTE, PERFORMÁTICO E AGRADÁVEL.

ZERO FALSE GREEN.
ZERO DATA LOSS.
LEVEL UP — NEVER DOWN.

---

ONE — DFL ENTREGAS | LIGEIRO CONTEXTUAL INTELLIGENCE & ADDRESS AUTHORITY

ADENDO CUMULATIVO — PR #33

GO — CONTINUE UNTIL DONE.

Preservar integralmente os mandatos anteriores e os desenhos GOLD aprovados.

LI01 — AUTORIDADE TRANSVERSAL DO LIGEIRO

O Ligeiro permanece subutilizado diante do patrimônio de dados já existente.

Não limitar sua responsabilidade à apresentação de indicadores e alertas.

Auditar e evoluir a fundação analítica existente para identificar acontecimentos, relacionar contextos, antecipar necessidades e recomendar ações fundamentadas.

Aproveitar informações existentes em Clientes, Pedidos, Endereços, Estoque, Compras, Rotas, Equipe, Recebimentos, Relatórios e Minha Loja.

Não criar motores analíticos paralelos desnecessários.

Não depender obrigatoriamente de serviços de IA generativa pagos.

Utilizar regras determinísticas, análises estatísticas e inteligência contextual quando suficientes.

Toda recomendação deve possuir evidência, contexto, validade, cobertura e ação pertinente.

LI02 — METEOROLOGIA OPERACIONAL

Complementando a determinação anterior, fica autorizada a preparação técnica e visual da integração meteorológica, desde que não comprometa o fechamento da candidata.

Preparar:

- Contrato independente de fornecedor.
- Adaptador meteorológico substituível.
- Localização baseada nas configurações da loja.
- Cache compartilhado e atualização controlada.
- Estados de indisponibilidade, dados expirados e falhas.
- Integração contextual com a fundação do Ligeiro.
- Interface GOLD na Home.
- Cenários sintéticos para homologação.
- Configuração de ativação e desativação.

Avaliar fornecedores que permitam uso comercial gratuito, documentando limites, licenciamento, necessidade de cadastro e atribuição.

Não contratar serviços pagos.

Não utilizar indevidamente planos gratuitos destinados exclusivamente a uso não comercial.

Não expor chaves no frontend nem transmitir dados pessoais de clientes ao fornecedor meteorológico.

Não apresentar previsões sintéticas como reais.

A inteligência meteorológica deverá futuramente relacionar condições climáticas com horários de funcionamento, demanda histórica, duração de entregas e disponibilidade operacional.

Priorizar segurança da equipe diante de condições adversas.

Não modificar automaticamente prazos, escalas ou rotas sem autorização.

AD01 — TRANSFORMADOR INTELIGENTE DE ENDEREÇOS

O proprietário aprovou a experiência de entrada do endereço completo em uma única linha, com distribuição automática nos campos estruturados.

Preservar essa experiência.

Investigar e corrigir estruturalmente o interpretador existente.

Não utilizar apenas separação por delimitadores ou expressões frágeis que confundam números presentes em nomes de ruas, complementos e referências.

Consolidar autoridade compartilhada para:

- Logradouro.
- Número.
- Bairro.
- Complemento.
- Ponto de referência.
- Cidade e UF.
- CEP, quando informado.
- Condomínio, bloco e unidade.
- Localização confirmada.

Preservar o texto original e distinguir informações recebidas, interpretadas, sugeridas e confirmadas.

AD02 — NORMALIZAÇÃO E SANITIZAÇÃO

Investigar abreviações, acentos, espaços, pontuação, erros ortográficos, caracteres indevidos e variações territoriais.

Reutilizar a autoridade territorial existente.

Não reduzir bairros compostos a prefixos genéricos.

Não modificar nomes próprios ou informações legítimas por sanitização excessiva.

Não inventar números, bairros, complementos ou coordenadas.

A normalização deve ser idempotente.

Campos corrigidos manualmente não podem ser sobrescritos silenciosamente pelo interpretador.

AD03 — AUTORIDADE RELACIONAL

Integrar o transformador à resolução de clientes e endereços existentes.

Corrigir um endereço não pode criar outro cliente.

Reutilizar cadastros e destinos confirmados quando houver correspondência inequívoca.

Distinguir correção ortográfica de mudança real de destino.

Respeitar integralmente as escolhas do proprietário sobre atualização do pedido, cadastro existente ou criação de outro endereço para o mesmo cliente.

Não gerar sufixos artificiais como solução para conflitos relacionais.

AD04 — AUTORIDADE GEOGRÁFICA

Distinguir interpretação textual, normalização, localização geográfica e confirmação humana.

Endereço organizado não significa endereço geograficamente confirmado.

Garantir que todos os consumidores utilizem o destino correto do pedido, inclusive mensagens de parada única, rotas, mapas, imagens, checklist e BOT.

Não substituir um destino confirmado pelo endereço principal do cliente.

AD05 — EXPERIÊNCIA GOLD

Aplicar o desenho GOLD encaminhado pelo Guardian.

Manter entrada rápida em linha única, campos estruturados, correção manual, indicação contextual do Ligeiro e conferência de localização.

Preservar identidade visual, tipografia leve, Progressive Disclosure e ausência de redundâncias.

Não transformar uma operação rápida em um formulário burocrático.

AD06 — LABORATÓRIO E GOVERNANÇA

Criar testes representativos de endereços brasileiros reais em estrutura, utilizando dados sintéticos.

Cobrir abreviações, ruas numeradas, datas em logradouros, condomínios, apartamentos, bairros compostos, ausência de número, referências, erros ortográficos, edição manual, importações repetidas e registros legados.

Validar concorrência, idempotência, persistência, sincronização e integridade relacional.

Incluir a matriz correspondente na homologação do Muse.

Registrar proteções permanentes em AGENTS.md e testes executáveis.

Não enfraquecer testes existentes.

Não reiniciar a engenharia, abrir PR concorrente ou realizar microdeploys.

A preparação meteorológica não deve bloquear a resolução dos problemas operacionais atuais.

ZERO FALSE GREEN.
ZERO DATA LOSS.
LEVEL UP — NEVER DOWN.
