# Cenários fictícios para a homologação do Muse (candidata de 25/12/2026)

Só na HML. Dados inventados; nenhum telefone real; nenhuma mensagem real. Cadastrar pela própria tela (não repetir seed nem reset hospedados). Conferir o SHA em `/api/system/release` antes de começar.

## Dados de apoio
- Clientes: "Cliente Teste A" (Rua Um, 10, ap 2, Centro) e "Cliente Teste B" (Rua Dois, 20, Bairro Alto).
- Motoboy "Motoboy Teste"; a mesma pessoa como integrante da equipe.
- Produtos: "Mussarela Teste" (kg, mínimo 5, saldo 3), "Pão Teste" (un, mínimo 40, saldo 8), "Refrigerante Teste" (un, saldo 0).
- Fornecedores: "Padaria Teste" e "Atacado Teste"; uma compra recebida com preço só para a Mussarela.

## Cenários e resultado esperado
| # | Fazer | Esperado |
|---|---|---|
| C01 | Importar um lote com iFood, Keeta ("30 reais pago") e um pedido da loja | Três rascunhos; nada unido sozinho; forma de pagamento da Keeta pendente, nunca Dinheiro |
| C02 | Trocar a origem de um pedido e voltar | Número e endereço reaparecem |
| C03 | Pagamento dividido; trocar modalidade | Divisão guardada e visível no detalhe |
| C04 | Abrir a central de alertas; ler, adiar e resolver | Ler não resolve; adiar volta depois; resolver remove |
| C05 | Duas rotas não iniciadas, uma com 3 paradas a mais | Ligeiro em Rotas compara paradas e valor, sem mover nada |
| C06 | Montar compra com os três produtos | Ligeiro diz quantos itens têm preço, o que cotar, e compara fornecedores |
| C07 | Iniciar turno com o "Motoboy Teste" também na equipe | Conta uma vez |
| C08 | Minha Loja e Mais | Resumo operacional recolhido; grupos sem caixas repetidas; fim da rolagem livre da barra |
| C09 | Diagnóstico local | Leitura do Ligeiro, ferramentas avançadas recolhidas; limpar histórico pede confirmação |
| C10 | Inspecionar vínculos | Diz o que conferiu neste aparelho; nada é alterado |
| C11 | Estoque, fornecedores e preços | Ícone e cor próprios por categoria, produto e fornecedor |
| C12 | Relatórios, todos os temas | Destaques do Ligeiro; rascunhos fora dos totais |

## Fora do alcance da HML hospedada
WhatsApp real, APK de homologação (faltam as configurações `DFL_HML_*`) e aparelho físico.

## Adendo 26/12/2026 — candidata atual (mesmo código da APK B759)

- Web HML: `https://dfl-entregas-tracking-hml.vercel.app`, revisão `957c295d` (código de `ad3e97ad`). Conferir em `/api/system/release`.
- Dados fictícios e contas de homologação inalterados. Não executar seed nem reset sem o `status` aprovado.

Frentes novas em relação à candidata anterior, a homologar:

1. Campos (DS08): moldura, foco, erro e leitura em Nova entrega, Editar, Compras, Despesas e Caixa de Entrada.
2. Rotas: ferramentas compactas e folha de sequência, com comparação e "Entregas mais cedo" (distância em linha reta quando não há matriz viária).
3. iFood pago antecipado: preenche Pix pago; pendente, contraditório, "cliente paga" e troco não viram pago.
4. Comunicação na ficha do pedido: etapas (recebido, saiu, entregue) e recuperação de avisos. Na HML não há envio real e a consulta automática não roda para o operador HML.
5. Caixa de Entrada: mesmo "Importar com Ligeiro" dos cadastros; colar acrescenta sem apagar, repetido não duplica.

Fora do alcance da Web: o "Colar" nativo do Android (só na APK) e teclado/escala de fonte do aparelho.
