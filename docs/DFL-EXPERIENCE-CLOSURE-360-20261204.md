# Experience 360 GOLD — fechamento de laboratório

Base: PR #6. R18 permanece independente até Site READY. Sem envio real, sem alteração de rules, sem produção durante laboratório.

## P0 materializado
- Scroll: cadastro/edição/movimentação não herdam histórico; listas/detalhes preservam contexto. Regressão Chromium com chaves antigas e viewport reduzido.
- Keyboard: VisualViewport, resize, focus, occlusão temporária e cleanup; sem polling; parser acima da prévia. Não simula teclado físico Android.
- Marketplace: um motor para Novo/Editar/Caixa. Identidade explícita iFood tem autoridade sobre formato de CEP; lote independente; não herdar dados de outro pedido, não descartar múltiplos pedidos na edição/99/Keeta; conflito de pagamento e falta de valor pedem revisão. Limite 16k sem truncar. Sem rede.
- P3: seleção de identidade visual por ID, sem select nativo; foto privada, fallback Google; regras não modificadas.
- Home: gesto manual pull-to-refresh somente no topo; preserva botão de acessibilidade e cooldown foreground. Sem polling de 30s.

## Pendências de auditoria transversal (não confundir com implementado)
- Medição física de teclado/IME, rolagem, captura/compartilhamento e velocidade no Android proprietário.
- Confirmações próprias implementadas nas ações de card e rota com revalidação e cancelamento seguro; ainda auditar ferramentas administrativas menos frequentes. Otimizar renderização dos cards, persistência local, consultas seletivas; evitar alterações indiscriminadas em autoridades financeiras e sincronização R18.
- Memória de scroll escreve no máximo uma vez por frame e apenas quando posição muda. Pesquisa Estoque/Caixa usa valor deferido sem alterar o índice ou criar I/O. Texto bruto por pedido mantém evidência de revisão sem duplicar dados de outra pessoa. Não há benchmark físico ainda.
- Homologar regras privadas reais e edição Uber em operação controlada; não criar pedidos reais no CI.
