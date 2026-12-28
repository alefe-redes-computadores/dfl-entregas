# Guardian R17 — Entregas (28/12/2026)

Parecer preliminar do Muse sobre `d1b297bb`: HOLD residual. Sem merge, produção, BOT ou mensagens reais.
Em 28/12 o dono mandou publicar a candidata R17 na homologação do Entregas assim que a Vercel liberar.
A publicação substitui a `d1b297bb`; o documento completo do Muse, se chegar depois, entra em nova rodada.

| Item | Causa encontrada | O que mudou | Evidência | Falta |
|---|---|---|---|---|
| E01 acesso bilateral | Proteção da Vercel no Site HML | Link temporário (~24 h) só no Site HML; produção intacta. Revogar ao fim da homologação | Endereço responde pela integração da Vercel | Ensaios do Muse (abrir, reabrir, validade, revogar) |
| E02 NOT_ISSUED | Pedido fictício avançado até "encerrado" não recebe link novo (regra D05); a tela só mostrava o código | Estado atual por cenário, ações desligadas no encerrado e explicação | `test-hml-tracking-gate` | Conferência na HML |
| E03 importação | "Site" não iniciava outro pedido: fundia no rascunho 99Food ou virava nome | Linha/cabeçalho do Site separa o pedido; origem a confirmar, texto preservado | `test-r16-import-identity` | Conferência com o texto real do Muse |
| E04 contadores | Regras iguais nos cenários testados; o recorte (dia × período) não estava dito | Início: "Pedidos do dia"; Relatórios sempre dizem as datas somadas | `test-r15-indicators-search`, `test-r16-counter-authority` | Conferência humana na HML |
| D02×D04 (achado do executor do Site) | Encerrar um retorno deixava o pedido do cliente sem resposta, e a taxa proposta ainda podia ser aceita | O encerramento responde como recusa e informa o Site; taxa já recebida não é alterada (decisão humana) | `test-redelivery-closure` | Ensaio integrado no Site |

## Certificação em laboratório (28/12/2026) e parecer de prontidão

**Código certificado:** `08b9811e` (PR #33). Homologação hospedada continua em `ca261c27`, sem as duas correções abaixo.

**Como foi testado:** Site `87cacee` e Entregas compilados, no navegador, em máquina isolada, com emulador do banco, contas e pedidos fictícios, e HTTPS local com os endereços da homologação. As jornadas rodaram sobre `ca261c27` com as correções aplicadas em cima.

### Executado de verdade no laboratório
| Item | Resultado |
|---|---|
| E01 links | Abrir, reabrir no mesmo aparelho, recusar outro aparelho, reemitir, D05 ligado/desligado, revogar. **Defeito:** depois de sair da tela não havia como revogar (`3d323a26`) |
| E02 encerrado | Não recebe link novo, com explicação |
| E03 multicanal | 99Food e Site em rascunhos separados |
| D01 | Falha, volta à loja, grátis por padrão, valor preservado |
| D02 | Pedido criado no Site, aprovado, rota, falha, pedido do cliente (telefone errado recusado; toque duplo não duplica), taxa de R$ 5, aceite, segunda rota, entrega, R$ 29 preservado e taxa registrada uma vez, avisos de volta ao Site |
| D02 × D04 | Encerrado com a tela do cliente aberta: o aceite é recusado. **Defeito:** o cliente passava a ver "Pedido cancelado" num pedido não cancelado (`08b9811e`) |
| D05 | Link reutilizável e encerramento ao desligar |
| Três sistemas | `test-one-real-tracking` passou com as versões fixadas no CI (Site `54a4c3b3`, Finance `b1a1b256`). **Defeito no teste:** podia falhar no meio e sair como aprovado |

### Simulado (provedor de mensagens falso, sem envio)
BOT Site × Entregas: 12 cenários; mensagens de retentativa (D03): 13 cenários; isolamento do link entre lojas e pedidos.

### Não aferido
Aparelho físico, APK, botão de login do Google, envio real, ambiente hospedado da Vercel, carga e volume de produção, regras de banco ativas em produção, backup de produção, "nova tentativa sem cobrança" pela tela (coberta só pelos roteiros).

### Testes, segurança, desempenho
- 392 roteiros locais: nenhuma falha nova; as falhas restantes fora do emulador já ocorriam em `ca261c27`. `tsc` limpo.
- `npm audit`: 3 críticas, 9 altas, 11 moderadas, **iguais às de `main`** (next 14.2.35, websocket-driver, cross-spawn). Não bloqueia por regressão; atualizar em trabalho próprio.
- Compilação: JS compartilhado 88,1 kB; Retornos 411 kB na primeira carga (não comparado com `main` nesta rodada).

### Configuração exigida (tudo desligado ou ausente = fechado)
- Link para pedido do Site ou lançado no app: exige `DFL_TRACKING_LEGACY_TENANT_ID` igual ao tenant (os pedidos reais não têm etiqueta) e `dfl_site` nas origens liberadas. **A HML do Entregas não tem essa variável**: lá só os cenários fictícios recebem link.
- Retentativas: `DFL_DELIVERY_FAILED_EMIT`, `DFL_REDELIVERY_REQUEST_ENABLED` (Entregas) e `DFL_SITE_TRACKING_REDELIVERY_ENABLED` (Site).
- Ao fim da homologação: revogar o link temporário do Site HML e o `DFL_SITE_TRACKING_UPSTREAM_BYPASS`.

### Publicação, dados, volta atrás
- Sem migração de dados nem de índices; nenhuma coleção nova gravada pelo app encontrada (busca por padrão). Regras de produção não são publicadas pelo deploy: conferir antes.
- Antes: exportar o banco (ou confirmar recuperação por ponto no tempo) e anotar o deploy atual.
- Volta atrás: promover o deploy anterior na Vercel. O cache do app passa de V6 para V7; o banco local novo é ignorado pela versão antiga.

### Parecer
- **Entregas sozinho:** tecnicamente apto a publicar **com as chaves de retentativa e de acompanhamento desligadas**, condicionado a CI verde, homologação física, backup/regras conferidos e autorização do dono. O Site de produção não precisa mudar para isso.
- **Retentativas e acompanhamento em produção:** dependem de publicar o Site (`main` não tem esses caminhos) e da configuração acima. **Sem GO bilateral.**
- Nenhum merge, deploy produtivo, migração ou troca do BOT foi feito.

**Publicação (28/12/2026):** o dono autorizou publicar a versão corrigida somente na homologação do Entregas. Sem mudança de variáveis; produção intacta.

## Certificação bilateral final em laboratório (28/12/2026, noite)

**Versões:** Entregas `bcc96c7e` (mesmo código de `08b9811e`; depois dele só documentos) × Site `2b3fcc51`. O Site HML já avançou para `98f4a968`; a diferença entre os dois não toca acompanhamento nem retentativas (contas de teste avançando pedidos) e não foi exercitada aqui. Substitui, onde divergir, o que a seção anterior diz sobre versões, homologação hospedada e variáveis.

**Três testes conjuntos:** BOT (12 cenários), retentativas (13) e isolamento de link passaram de novo.

**Jornada no navegador (dados fictícios):**
| Item | Resultado |
|---|---|
| E01, E02, E03, D05 | Passaram |
| D01 / D02 com taxa | R$ 29 preservados, taxa de R$ 5 aceita, cobrada e registrada uma vez; telefone errado recusado; toque duplo não duplica |
| D02 sem cobrança (pela tela, antes não aferido) | Loja confirma, pedido reinserido em rota, valor igual, cliente vê "Saiu para entrega" |
| Recusa pela loja | Cliente vê "A loja não conseguiu confirmar", com "Falar com a loja". "Pedir de novo" sem nada novo não reabre (proteção contra repetição); com recado novo, chega à loja |
| D02 × D04 | Aceite na tela antiga recusado; sem "Pedido cancelado" |
| Cancelamento pelo cliente (pedido agendado) | Um aviso só ao Entregas; repetir não duplica; sai da fila |
| E04 contadores | Início e Relatórios abertos, com rótulos e sem erro de console; coerência dos números não reconferida (já aprovada pelo Muse) |

**Observação para o Site (não impede):** depois da recusa, "Pedir de novo" sem mudar o recado responde como sucesso e a tela continua igual; o cliente pode achar que o botão não funcionou.

**Configuração da homologação:** faltava `DFL_TRACKING_LEGACY_TENANT_ID` (pedidos, inclusive do Site, não têm etiqueta de loja, então não recebiam link). Criada com `DFL_HML_A` só no projeto Vercel de homologação do Entregas e aplicada por esta publicação. Proteções de acesso da Vercel inalteradas. Para pedido do Site lá ainda é preciso "Ligar ensaio" em `/hml` (libera a origem do Site). Desligar: remover a variável e republicar.

**Gates:** CI de `bcc96c7e` verde (`build-hml` pulado por desenho). Código inalterado desde `08b9811e`, então testes, `tsc`, auditoria de dependências, desempenho, dados, migrações, backup e volta atrás acima seguem válidos. `main` não se moveu; PR #33 sem conflito.

**Parecer terminal:**
- Laboratório bilateral: **aprovado** para `bcc96c7e` × `2b3fcc51`.
- Homologação hospedada: **pendente** (Muse/dono rodarem D01–D05 lá; não foi aferida por mim).
- Produção: **não autorizada e sem GO**. Faltam homologação hospedada e física, backup e regras conferidos, decisão sobre o Site de produção (sem ele não há retentativa nem acompanhamento) e a sua autorização. BOT de produção, mensagens reais e banco: nada alterado.
- BOT (avisos automáticos de retentativa): ligar em produção exige aplicar no banco do BOT a mudança proposta no repositório do Site (`reserve-redelivery.PROPOSAL.sql`); a volta atrás está pronta aqui. Não aplicada.
