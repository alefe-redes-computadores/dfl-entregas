# Matriz de re-homologação — sucessora da B763 (27/12/2026)

Estado de cada item no código. **Certificado** só o Muse e o dono podem declarar; aqui "verificado em laboratório" significa teste local com dados fictícios. O relatório MASTER do Muse e quatro capturas do complemento físico não foram anexados a esta engenharia: o confronto foi com o texto dos mandatos e as imagens recebidas.

| Item | O que retestar no aparelho | Estado |
|---|---|---|
| P0-01 lote | Colar vários pedidos; conferir que nenhum some e que cada um abre para revisão | verificado em laboratório |
| Legado misturado | Diagnóstico: lista observações com marcas de duas plataformas, só leitura | verificado em laboratório; nenhum histórico alterado |
| P0-02/03 parsers | Endereço Keeta e textos 99Food | verificado em laboratório |
| P0-04 dinheiro | Pedido com parte paga na plataforma: card, rota, saída, conferência, mensagens, imagem | cards, rota e saída verificados; relatórios usam a mesma autoridade financeira, sem cenário novo próprio |
| P0-05 HML | Nenhum caminho leva ao Admin ou Site oficial | verificado em laboratório; a APK principal é a variante de produção e não tem isolamento |
| HF01/02 | Cards compactos; cliente como título no organizador | verificado em laboratório |
| Composição do pedido | Combo com adicionais repetidos: destaque único no preparo, quantidade correta | verificado em laboratório; distribuição por lanche lida do Site (`scripts/test-one-site-unit-composition.cjs`); ponta a ponta na HML pendente |
| Taxa padrão (HF11) | Novo pedido manual abre com o padrão da loja | verificado em laboratório |
| Endereços (HF12) | Estados honestos de localização; mapa confirmado pelo cliente na mensagem | verificado em laboratório (`scripts/test-one-destination-authority.cjs`); município configurável em Minha Loja; a mensagem de parada única recebe o cadastro e usa o mapa salvo do mesmo endereço (conferido no código em 27/12) |
| Compras × Estoque | Lançar, repetir, estornar, unidade incompatível; custo médio visível ou "sem custo registrado" | verificado em laboratório |
| Comunicação | Acerto (texto e imagem), dinheiro da rota, lista de faltas, aviso de saída | verificado em laboratório; aparência no WhatsApp real não verificada |
| BOT | Confirmação agrupada e textos curtos | preparado, não publicado |
| Site | Composição e comunicação | outra sessão (PR #188); não certificado aqui |

## Por que o CI estava verde com bloqueios do Muse
Os gates conferem contratos conhecidos com dados fictícios. Os defeitos apontados eram de cenários que nenhum teste exercitava (lote misto, pagamento parcial na plataforma, ligação para o site oficial no HML), e a APK testada no aparelho é a variante de produção, diferente do ambiente do laboratório. Cada defeito corrigido ganhou teste próprio; cenários não previstos continuam dependendo da homologação física.
