# R19 — intervenção na sincronização e na autoridade operacional (29/12/2026)

Candidata reprovada: Entregas `b09ea059d551` × Site `84b06f16773a`.

## Falha: retirada, reinserção e início de rota recusados sem saída

1. **Causa comprovada.** A busca incremental partia da gravação mais recente **do próprio aparelho** (menos 5 min). Uma mudança anterior a esse ponto, feita pelo Site, pelo servidor ou por outro aparelho, nunca era trazida. Exclusões também não eram percebidas, e "Sincronizar agora" usava o mesmo caminho.
2. **Mecanismo.** A cópia local ficava velha para sempre. As transações que conferem a versão recusavam corretamente a gravação ("Este pedido foi atualizado em outro aparelho"), sem nada que atualizasse o registro.
3. **Por que os testes não viram.** Rodavam em aparelho único, com dados novos e dentro dos 5 minutos.
4. **Impacto.** Toda escrita com conferência: retirar, mover, reordenar, iniciar e encerrar rota, editar pedido, reinserir retorno.
5. **Intervenção.** `lib/operation/open-set-reconciliation.ts`: o ponto de partida não passa da última sincronização confirmada (30 min de sobreposição; instalação sem essa marca baixa tudo uma vez, o que cura aparelhos já presos); rotas abertas e pedidos não concluídos vêm sempre do servidor; o que sumiu só é retirado da cópia com confirmação do servidor e sem escrita pendente; recusa por cópia velha atualiza e pede **novo toque** (nada é repetido sozinho).
6. **Contra reincidência.** `scripts/test-r19-sync-authority.cjs` (no pré-APK).

## Aviso de operação sem confirmação

Depois de reinício, o aviso só saía em Mais → Diagnóstico. Agora o próprio aviso tem "Atualizar e encerrar o aviso": atualiza do servidor e só então encerra. Nenhuma operação é repetida ou descartada.

## Evidência em laboratório (aplicação real, emuladores, dados fictícios)

| Cenário | Antes | Depois |
|---|---|---|
| Aparelho com cópia velha, retirar da rota | recusado sempre, mesmo após recarregar | grava no servidor |
| Mudança com a tela aberta, retirar | recusado | avisa, atualiza, 2º toque grava |
| Início de rota com mudança feita fora | — | pede nova conferência, grava a saída |
| Reinserir retorno (mudança antiga e com tela aberta) | — | avisa, 2º toque grava |
| Aviso de operação sem confirmação | só no Diagnóstico | encerra no próprio aviso |
| Par com o Site: nova tentativa, taxa aceita, reinserção, conclusão | — | Site "Finalizado" |
| Par: recusa, novo pedido, encerramento com tela do cliente aberta | — | aceite antigo recusado (404) |
| Par: Pix confirmado no Entregas e no Site | — | pago nos dois, um envio por sentido |

`node scripts/pre-apk.cjs`: 529 suítes sem erro. `tsc` limpo.

## Não aferido
- Homologação hospedada (não há login das contas de teste para o executor) e aparelho físico.
- "Copiar chave" e "Já paguei" não foram refeitos na tela do laboratório nesta rodada (código não alterado; cobertos pelas suítes).
- Não foi possível ler os registros do aparelho usado no parecer: a causa acima foi reproduzida com o mesmo sintoma, não observada no aparelho dele.

## Custo e desempenho
Cada sincronização consulta também rotas abertas e pedidos não concluídos. Aparelho atualizado faz uma leitura completa uma única vez.

## Testes ajustados
- `test-v112-r92-snapshot-integrity`: a sobreposição agora é contada a partir da última sincronização confirmada.
- `verify-operation-integrity-v57`: a proibição de leitura global de pedidos admite somente a consulta de não concluídos.

## Publicação na homologação
Autorizada pelo mandato após a pré-certificação. Par hospedado: Site HML `8d91eb3281b8`. O laboratório usou o Site `8d57d1ec`; entre os dois, a comunicação entre os apps (rotas de integração, bibliotecas de integração e regras) não mudou.
Retorno: republicar `b09ea059d551`.

## Portão terminal: queda de conexão no envio (29/12, laboratório isolado com emuladores)

Três defeitos reais encontrados e corrigidos (031678ec):
- erro em inglês quando a conexão caía no envio;
- resposta do servidor perdida: repetir acusava "há outros pedidos nesta parada" embora já estivesse gravado;
- app fechado no meio do envio: a retirada sumia sem aviso ao reabrir (agora entra no diário de gravações).

Comprovado: sem internet o servidor não muda e o segundo toque grava uma vez; só a primeira resposta perdida = sucesso, gravado uma vez; gravação feita sem internet e app fechado = chega ao servidor ao reabrir, na ordem certa, com aviso de conferência; o aviso só se encerra com a fila do servidor vazia.
Não exercitado em tela: início de rota e conclusão com resposta perdida, inclusão e alteração concorrentes (cobertos só pelas suítes).
Consumo: cada sincronização lê rotas abertas, entregas não concluídas e, só para registros abertos localmente que não voltaram, o documento no servidor (lotes de 20). Sem consulta periódica nova.
