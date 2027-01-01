# Roteiro único de homologação do Entregas (28/12/2026)

Só o que depende de uma pessoa. Tudo na homologação, com dados de teste, sem mensagem a cliente.

**Versões publicadas (conferidas em 28/12, 11:30 UTC):**
- Site: versão `1500aded6564` em `/api/health` (`dpl_6p5nb7N8dag9gvziJGQqTVZuHk1X`).
- Entregas: `d1b297bb83e5c4cb2090c9a8e4430736e26045c6` (`dpl_8mzZNbPtwLVnnWTiaHr7X8Ef67po`), em
  https://dfl-entregas-tracking-hml.vercel.app (conferir em `/api/system/release`).

D05 começa desligado. Produção, BOT e mensagens reais não mudam.
Se o ensaio começar, ninguém publica por cima sem combinar.

## 0. Liberação de links (R16)
Em `/hml`, com a conta de teste: o modo não pode aparecer como "não preparado". Se algo ainda bloquear,
a própria tela diz a causa. Anote a frase.

## 1. Importar complementando (CI-R15-08)
1. Nova entrega › 99Food › Entrega DFL. Digite cliente e número do pedido.
2. Cole só um endereço. A prévia não pode acusar falta do que você digitou.
3. Toque em "Aplicar endereço" e confira que nada digitado mudou.
4. Cole um texto com outro valor depois de preencher o valor: deve aparecer "Manter" ou "Usar o do texto".

## 2. Caixa de Entrada em lote
1. Importe três pedidos de teste, selecione e lance juntos.
2. Confira a revisão, os pedidos criados e que só saiu da Caixa o que foi gravado.
3. Repita com um pedido incompleto: ele fica na Caixa, com o motivo.

## 3. Previsão do tempo
Com a conta de teste, a previsão deve aparecer no Início.

## 4. Retentativas D01–D04, com o Site
No Site, peça nova tentativa de um pedido de teste; aqui, confirme (grátis por padrão). Repita cobrando taxa:
a saída só libera depois do aceite no Site. Por fim, encerre um caso registrando o reembolso.

## 5. Link que abre mais de uma vez (D05)
Ligar é a sua autorização. Endereço: `/hml`.
1. "Preparar / restaurar cenários". 2. "Ligar ensaio". 3. No cenário "saiu", "Gerar link" e abra-o duas vezes,
de preferência em outro aparelho. 4. Revogue em Mais › Acompanhamento e confirme que não abre.
5. Gere outro, "Avançar estado" até concluir e confira que fica só consulta. 6. "Desligar ensaio": o link para de abrir.

Os prazos de 48 horas e 30 dias são cobertos por teste automático, não por este roteiro.
