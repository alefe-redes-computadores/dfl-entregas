# Caderno visual do proprietário (23/12/2026) — referência vinculante

Imagens são piso mínimo. Muda-se a estrutura (e componentes, regra ou arquitetura quando preciso).
**Ícones das plataformas continuam os atuais.** Tela ou opção não desenhada é refeita no mesmo padrão, sem sumir.
Campos, regras de estoque, permissões e contratos comerciais existentes são preservados.

## Lote 1 (20 imagens) — Área 01 (cadastro) e Área 02 (estoque e abastecimento)

Estado: N = não implementado · P = parcial · I = implementado aguardando certificação.

| Desenho | Conteúdo essencial | Estado |
| --- | --- | --- |
| V31 Nova entrega | Cabeçalho com atalho de seções; origem em 5 quadros (DFL, iFood, 99Food, Keeta, Site com cadeado); canal Loja/WhatsApp; modalidade em pílulas; "Selecionar rota"; cliente; endereço; valor; linha "Bebidas do pedido"; pagamento Pix/Dinheiro/Cartão + dividir; observações | P |
| V31 plataforma | 3 quadros iFood/99Food/Keeta; "Importar com Ligeiro"; identificação (número, ID complementar, conferida, mais de um pedido); modalidade Entrega DFL/Retirada/pela plataforma; subsídio; faixa "Pago pela plataforma"; urgente | P |
| V31B Cliente e endereço | Busca; nome; WhatsApp; endereço colável; Colar/Ditado/Localização; rua+número, bairro, cidade fixa, complemento; "Conferir localização" | P |
| V31C Valores, bebidas, pagamento | Bloco verde do valor; linha azul de bebidas; 4 formas em grade com selecionada marcada | N |
| V31D Observações e avançadas | Observações; "Entrega urgente"; acordeão "Opções avançadas" (teste, operacional); total + um só botão amarelo "Cadastrar pedido" | P |
| V31F Pedidos do Site | Cadeado; Ligeiro "Não precisa cadastrar novamente" + "Abrir pedidos do Site" | N |
| V32 Nova rota | Nome; motoboy disponível × com rota em andamento; Ligeiro; responsável; troco inicial; "Criar rota" amarelo | N |
| V33 Menu "Ir para seção" (revisado, colorido) | Ícone e cor por seção; só seções do contexto; fecha por seleção, toque fora, voltar ou X | N |
| V34 Bebidas do pedido (revisado) | Busca; linha com ícone de garrafa/lata por cadastro; − quantidade +; não cadastrada em acordeão; unidades; "Confirmar bebidas" azul | N |
| V39 Ficha do produto | Saldo e equivalência em fardos; custo médio e valor; Movimentar/Comprar/Editar; mínimo e meta; linhas de navegação | N |
| V40 Editar produto | Campos arredondados; embalagens; códigos e configurações recolhidos; "Salvar produto" verde | N |
| V41 Nova compra | Ligeiro "Recuperei sua compra"; fornecedor; produtos com último preço; custos e observações; total; "Revisar compra" amarelo | P |
| V42 Seleção | Fornecedor por categoria; produto com + | N |
| V43 Detalhes da compra | Valor e situação; produtos; coleta vinculada; Ligeiro; "Conferir recebimento" verde | P |
| V44 Fornecedores | Busca; linha por fornecedor com ícone de categoria; duplicados nunca fundidos automaticamente | N |
| V45 Ficha do fornecedor | Contato/Endereço/Comprar; históricos e coletas | N |
| V46 Inteligência de preços | Produto selecionado, último preço, histórico; Ligeiro; evolução, comparação, variações; sem "melhor preço" sem base comparável | N |

## Determinações VF49–VF58

VF49 seletor de endereço no padrão do app · VF50 coerência temporal da inteligência de clientes (2026 é o ano corrente: conferir a data completa antes de chamar de erro) · VF51 destaques comerciais acionáveis · VF52 movimentação zerada × conferência sem alteração (I) · VF53 avisos não cobrem o cabeçalho · VF54 Caixa de Entrada vazia enxuta · VF55 contadores oscilando entre 8 e 0 · VF56 hierarquia das ações primárias · VF57 equivalências de embalagens · VF58 confiabilidade das previsões de abastecimento.

Lotes das demais áreas (03, 04, 05) ainda não recebidos.
