# Guardian R18 — Entregas (29/12/2026, horários em UTC)

## Autorização do dono
Publicar a correção só na homologação do Entregas, com os gates do GitHub aprovados e sem homologação do Muse em andamento. Sem produção.

## Condições conferidas antes de publicar
- Gates do GitHub no commit `6d2aae6a5fea`: todos aprovados (`build-hml` pulado por desenho).
- Muse: nenhuma chamada ao servidor da homologação do Entregas nas 4 h anteriores (log de execução). Uso só dentro do aparelho não apareceria nesse log.

## O que esta candidata muda
- Retirada/balcão com Pix antecipado: a tela mostra o motivo do bloqueio e desativa a conclusão.
- Só na homologação: saída, falha, retorno e conclusão da conta de teste chegam ao Site sem o botão manual.

## BOT / agendador de produção (configuração preservada, só leitura)
- Chamadas a `POST /api/integration/worker` em produção, todas `ok: true`: 28/12 23:49; 29/12 00:05 e 00:20 (antes da mudança, de 15 em 15 min); depois da mudança (~00:25): 01:00 e 02:00.
- Isso comprova o **agendamento** fora do horário da loja (de hora em hora). A janela de 15 min (quinta a domingo, 18h–24h de Brasília) ainda não foi observada depois da mudança.
- Isso **não** comprova as retentativas: a produção roda a `main`, sem a PR #33. Retentativa em produção não está ativa, e o BOT de produção não foi alterado.

## Itens antigos ainda sem conclusão (conferidos em 29/12)
Com código e teste na PR (fora desta lista): recebimento posterior por cliente, composição por lanche do Site, correções B762/B763, ações em lote para adicionar pedidos à rota, seletor de produtos por categoria, central de notificações (NT07–NT11).

| Item | Situação | O que falta |
|---|---|---|
| L23 contato sugerido | Não implementado | Contrato com o BOT: o Entregas não recebe a resposta nem o "não quero mensagens" do cliente |
| L09 mesma visita | Só o aviso | Agrupar muda a remuneração por parada: decisão do dono |
| DS20 confirmar entrega iFood | Parcial | Digitar o código não confirma no iFood; exige integração com o iFood |
| DS23 cancelar pedido manual | Parcial | A operação "Cancelar" manual não existe; é regra de negócio a definir |
| DS60, DS61, DS65, V41, V43–V46, V66, V71 | Parcial no caderno de 24/12 | Não reconferidos contra o desenho nesta rodada |
| DS08 teclado e fonte | Conferido em navegador (26/12) | Aparelho Android físico |
| Entradas exatas do Muse (R13-II §01) | Aberto | Não recebidas |
| Homologação hospedada D01–D05 e Pix; homologação física do APK | Pendente | Muse e dono |
