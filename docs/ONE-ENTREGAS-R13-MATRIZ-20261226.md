# R13 — matriz cumulativa (26/12/2026)

Base: candidata homologada `957c295d`, veredito **NÃO HOMOLOGADO**. Trabalho na PR #33, branch `claude/epic-fermat-is4y8s`. Nada foi publicado na HML nem virou APK depois da `957c295d`.

Estados: **corrigido** (código + teste local), **conferido no navegador** (emuladores), **aberto**, **externo**.

| Item | Estado | Onde / evidência |
|---|---|---|
| F01 lote misto sem perda | corrigido, conferido no navegador | `marketplace-text-parser.ts`, `test-one-import-integrity.cjs`; inclui canal e número na mesma linha (“Keeta 1316”) |
| F02 Keeta | corrigido | linhas soltas, “30 reais pago”, bebida solta, cliente de um nome só, “Pagamento: pago” |
| F03 troca de origem | corrigido | número e texto colado permanecem (`app/entregas/nova`) |
| F04 “pago” sem forma | corrigido | “pago” informado só pela plataforma vira **Pago pela plataforma**, sem Pix, dinheiro ou cartão presumidos (decisão do proprietário de 26/12, substitui a de 25/12); `test-one-platform-paid.cjs`, `test-one-ifood-prepaid.cjs` |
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
| Laboratório completo de telas | aprovado | ver seção Certificação |
| Remuneração em agrupamento no mesmo prédio | sem mudança | o app só avisa; depende do proprietário |
| L23 contato sugerido, reenvio, respostas | externo | depende do BOT |

## Segunda ordem do Guardian R13 (26/12/2026)

| Item | Estado | Evidência |
|---|---|---|
| §01 Entradas exatas do Muse | aberto, depende do proprietário | não há arquivo com elas no Drive nem no Gmail conectados |
| §01 Reinterpretar sem dado obsoleto, preservando o que o operador digitou | corrigido, conferido no navegador (360 px) | releitura troca só o que a anterior preencheu (nome, telefone, endereço, mapa, valor, adicionais); commit `2b5662c4` |
| §02 Situação × forma × origem × confirmação | corrigido | `payment_method_assumed`, `lib/payment-evidence.ts`, `test-one-payment-evidence.cjs`; commit `2b6d4ef9` |
| §02 Pix sugerido fora de caixa, relatórios e indicadores | corrigido | não entra em “Pix com baixa”, nem nos totais por forma; aparece como “forma não confirmada” |
| §02 Regra do iFood (“pago” → Pix) | substituída em 26/12 | ver F04 |
| §04 Laboratório completo | aprovado em 320, 360, 390, 412 e 430 px | seção Certificação |
| §04 Desempenho | medido; a candidata está um pouco mais lenta que `main` | seção Certificação |

## Integração Site × Entregas × BOT (§07)
Situação no projeto Vercel `dfl-entregas-tracking-hml`: as variáveis de integração existem (nomes conferidos; valores não foram lidos). O Muse viu “núcleo desligado” e emissão não liberada. Para liberar, nesta ordem:
1. Conferir que `DFL_TRACKING_GATE1_ACTIVE` vale `1` na HML (é o “núcleo”).
2. Entrar em `/hml` com a conta de teste e usar **Preparar cenários** (libera a emissão no modo manual).
3. Gerar o link de um cenário e abri-lo no Site de homologação, com o executor do Site.

Nenhuma mensagem real, emissão automática ou serviço produtivo é ativado. BOT: retentativas, respostas, contato sugerido, histórico e reenvio continuam dependentes dele.

## Certificação (26/12/2026)

- **Telas:** `DFL R85 Entregas hermetic lab` (execução 51958446952), commit `4a9d388f`, aprovado em 320, 360, 390, 412 e 430 px; emulador do Firestore, busca e regressões, build estático e proteção do Centro de Acompanhamento também aprovados.
- **Execução local:** aprovada em 320, 360 e 390 px; interrompida em 412 px porque o servidor de desenvolvimento passou do limite de memória da máquina (sem falha de teste).
- **Testes locais:** tipos e suíte completa aprovados.
- **Fonte grande e teclado** (360 px, texto em 130%, 10 telas principais): nada estoura a largura; na Nova entrega com 420 px de altura nenhum dos 10 campos fica coberto. Corrigidos: saudação do Início cortada em três linhas e botões do Estoque empilhados. O laboratório completo acima é anterior a esta correção e roda de novo no envio.

### Desempenho (exportação estática, emuladores, 390 px, processador 4× mais lento, até o conteúdo completo, em ms)
| Tela | `main` d36a8789 (1ª / 2ª) | candidata (1ª / 2ª) | Aberturas |
|---|---|---|---|
| Início | 1706 / 463 | 1896 / 536 | 11 |
| Início (repetição) | 1573 / 461 | 1680 / 512 | 21 |
| Entregas | 1409 / 359 | 1532 / 416 | 11 |
| Mais | 428 / 388 | 468 / 477 | 11 |

A candidata fica de 0,04 a 0,19 s mais lenta. No Início, a repetição confirmou +0,11 s na 1ª e +0,05 s na 2ª abertura; as faixas das duas versões se sobrepõem. Medir no aparelho físico.

- **Comparação com o MASTER GOLD** (capturas do laboratório): Minha Loja segue a hierarquia e a gestão em linhas da prancha C09; no Relatórios foi corrigida a frase que colocava “4 pedidos em aberto” dentro de “1 Entrega DFL”. Isso é revisão do executor, não homologação.

## Condição para nova publicação
Autorização do proprietário para o envio `[hml]` e para um APK; depois o Muse reexecuta a homologação integral. Merge e produção em HOLD.
