# Contrato proposto: "Combinado com o cliente" (L28)

Estado em 25/12/2026: o Entregas já recebe e mostra o envelope; **o Site ainda não envia**. Sem envelope, nada aparece. Depende do executor do Site e do Guardian aprovar o formato.

Campo opcional `agreement` no payload de `order.created` do Site:

```json
{"version":1,"expiresAt":"2026-12-26T01:00:00Z","facts":[
  {"type":"without","item":"cebola"},
  {"type":"dropoff","place":"portaria"},
  {"type":"window","from":"20:00","to":"20:30"}]}
```

- Até 3 fatos; só os três tipos acima. `item`: letras, números e espaços, até 30 caracteres. `place`: `portaria`, `porta`, `recepcao` ou `vizinho`. Sem texto livre, sem dado pessoal, sem conversa.
- Fato desconhecido é ignorado; envelope inválido ou vencido não aparece.
- Depois de uma tentativa de entrega sem sucesso, a janela deixa de ser exibida.
- Gravado só na criação do pedido. Atualização do combinado depois disso fica para uma versão futura.
- Volta ao Bão: pelos eventos reais já existentes (saída, entrega, ocorrência). Nenhum emissor novo.
