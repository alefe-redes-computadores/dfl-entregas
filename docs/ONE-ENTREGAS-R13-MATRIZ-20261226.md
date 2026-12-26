# R13 — matriz cumulativa (26/12/2026)

Base: candidata homologada `957c295d`, veredito **NÃO HOMOLOGADO**. Trabalho na PR #33, branch `claude/epic-fermat-is4y8s`. Nada foi publicado na HML nem virou APK depois da `957c295d`.

Estados: **corrigido** (código + teste local), **conferido no navegador** (emuladores), **aberto**, **externo**.

| Item | Estado | Onde / evidência |
|---|---|---|
| F01 lote misto sem perda | corrigido, conferido no navegador | `marketplace-text-parser.ts`, `test-one-import-integrity.cjs`; inclui canal e número na mesma linha (“Keeta 1316”) |
| F02 Keeta | corrigido | linhas soltas, “30 reais pago”, bebida solta, cliente de um nome só, “Pagamento: pago” |
| F03 troca de origem | corrigido | número e texto colado permanecem (`app/entregas/nova`) |
| F04 “pago” sem forma | corrigido, com ressalva | Pix presumido não atravessa para outra origem. **Decisão do proprietário:** no iFood, “pago” continua virando Pix (regra dele de 25/12) |
| Texto exato do teste do Muse | aberto | não está disponível; a reprodução usa formatos equivalentes |
| Rascunho × cadastrado, ativos × históricos | corrigido | `lib/operation/active-orders.ts`, `test-one-active-orders.cjs` |
| Relatórios (“Entregas em rota 10”) | corrigido | total deixa de se chamar “em rota”; pedidos em aberto aparecem |
| Início com “0 pedidos” ao lado de ação | corrigido | `OperationReadiness.tsx` |
| Loja escondia rota de ontem | corrigido | aviso junto de “Operação de hoje” |
| Repetidos barrados contados como 0 | corrigido | Caixa de Entrada |
| Notificações 8 × 4 | explicado na tela | o número do sino soma ações e avisos não lidos (contrato testado) |
| Despesa do acerto (bruto × líquido R$ 12) | explicado na tela | a despesa é a diária inteira; vales não geram segunda despesa; regra financeira inalterada |
| Clientes com o mesmo nome | corrigido (aviso) | lista pede conferir telefone e endereço; nada é unido sozinho |
| Rótulos cortados no Estoque | corrigido, conferido em 360 e 320 px | nomes em até duas linhas; contagem e filtros em 320 px |
| Ligeiro baseado em fatos | revisado | recomendações recalculadas a cada leitura; `ligeiro-attention.ts` |
| Laboratório completo de telas | ver seção Certificação | |
| Remuneração em agrupamento no mesmo prédio | sem mudança | o app só avisa; depende do proprietário |
| L23 contato sugerido, reenvio, respostas | externo | depende do BOT |

## Integração Site × Entregas × BOT (§07)
Situação no projeto Vercel `dfl-entregas-tracking-hml`: as variáveis de integração existem (nomes conferidos; valores não foram lidos). O Muse viu “núcleo desligado” e emissão não liberada. Para liberar, nesta ordem:
1. Conferir que `DFL_TRACKING_GATE1_ACTIVE` vale `1` na HML (é o “núcleo”).
2. Entrar em `/hml` com a conta de teste e usar **Preparar cenários** (libera a emissão no modo manual).
3. Gerar o link de um cenário e abri-lo no Site de homologação, com o executor do Site.

Nenhuma mensagem real, emissão automática ou serviço produtivo é ativado. BOT: retentativas, respostas, contato sugerido, histórico e reenvio continuam dependentes dele.

## Condição para nova publicação
Autorização do proprietário para o envio `[hml]` e para um APK; depois o Muse reexecuta a homologação integral. Merge e produção em HOLD.
