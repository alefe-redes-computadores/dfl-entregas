# Confirmação automática: composição consolidada (preparado, NÃO publicado)

Causa: no worker `dfl-messaging-worker` (versão 97, conferida em 27/12/2026 por leitura), `itemLines`
junta `selectedAddons` com `join(", ")`; quatro adicionais saem como quatro nomes repetidos, e a
composição do combo não aparece.

Correção: substituir apenas a função `itemLines` por `itemLines.ts.txt` (inclui `countNames`).
`itemLines.anterior.ts.txt` é a volta. A distribuição por lanche continua vindo do recado do próprio
pedido (`observation`), sem inferência.

Publicar no Supabase exige autorização do dono. Teste: `node scripts/test-bot-composicao.cjs`.

- `status-curtos.ts.txt`: textos de "em preparo" e "pronto" sem repetição. Também não publicado.
