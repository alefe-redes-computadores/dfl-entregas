# Contrato proposto: "Combinado com o cliente" (L28)

Estado em 25/12/2026: o Entregas recebe e mostra o envelope (branch da PR #33, ainda não publicado em HML); o Site informa que envia `dropoff` e `window` na HML dele. Ensaio de ponta a ponta ainda não feito. Sem envelope, nada aparece.

Campo opcional `agreement` no payload de `order.created` do Site:

```json
{"version":1,"expiresAt":"2026-12-26T01:00:00Z","facts":[
  {"type":"without","item":"cebola"},
  {"type":"dropoff","place":"portaria"},
  {"type":"window","from":"20:00","to":"20:30"}]}
```

- Só os três tipos acima: `without` (personalização do produto), `dropoff` (instrução de entrega) e `window` (solicitação de horário). Pagamento e retiradas continuam nos campos próprios do pedido.
- `window` é solicitação, não compromisso: aparece como "prefere 20:00–20:30 (não confirmado)", sob o título "Pedido pelo cliente".
- Todos os fatos válidos são exibidos (um limite de 20 só contém envelope abusivo). Se o Bão apresentar só 3 ao cliente, isso é da apresentação inicial dele.
- Versão 1 permanece retrocompatível. `item`: letras, números e espaços, até 30 caracteres. `place`: `portaria`, `porta`, `recepcao` ou `vizinho`. Sem texto livre, sem dado pessoal, sem conversa.
- Fato desconhecido é ignorado; envelope inválido ou vencido não aparece.
- Depois de uma tentativa de entrega sem sucesso, a janela deixa de ser exibida.
- Gravado só na criação do pedido. Atualização do combinado depois disso fica para uma versão futura.
- Volta ao Bão: pelos eventos reais já existentes (saída, entrega, ocorrência). Nenhum emissor novo.
