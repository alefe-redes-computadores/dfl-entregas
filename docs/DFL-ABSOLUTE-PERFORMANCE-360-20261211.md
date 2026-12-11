# Guardian IV — ABSOLUTE PERFORMANCE 360 GOLD
Ativação expressa: homologação B725, transição segura, ausência de regressões impeditivas confirmadas pelo proprietário em 11/12/2026. Baseline 7545c2444f418518a47f0ca871af815341296058, tree b68ee3d338dad673af97f2be96388ff5018b202e; PR21 integrada; pipeline 48824756569 concluído. APK B725 33.782.839 bytes, digest 23e70d8151745bd03668b8c91519bfe37ef063e78691ca512c7fbf1cbe9900c7; B724 13.546.793 bytes. Assinatura validada pelo pipeline; tamanho não prova degradação. PR8 histórica intocada.

## A — medir antes de alterar
- 120 amostras pareadas por volume (100/1.000/8.000 entregas), ordem alternada e aquecimento; busca e índices reais, modelo de serialização explicitamente não equivalente ao write Zustand; p50/p95/p99 por workload. Fonte baseline via git show.
- Diário R230: acima de 40 pendências, pendência anterior a 7 dias e reinício; diagnóstico, não afirmar proteção implementada.
- R85 Chromium: tempo até fixture Home, recursos por largura; Next dev inclui compilação e substitui auth/sync, NÃO startup produtivo. Sem retirar assertions/gates/capturas.
- Export estático: inventário bytes/extensão/maiores arquivos, não confundir com APK.
- Pendentes: Android físico, latência remota, renderizações, rede/bateria, ACK perdido, FCM e crash/reboot. Não declarar ganhos antecipadamente.

## Frentes
B: initData 14 leituras em Promise.all; fronteiras de consistência, serialização Zustand/Firestore, ACK/CAS e isolamento.
C: diário limitado, retentativas e reconciliação; sem replay paralelo. Header/ConnectivityRecovery/NativeRuntime.
D: OCR ML Kit bundled Latin candidato para aumento APK (ainda não comprovado por inventário binário); preservar OCR offline. Push como dependência não comprova entrega. FCM https://firebase.google.com/docs/cloud-messaging/android/receive-messages; WorkManager https://developer.android.com/develop/background-work/background-tasks/persistent; Macrobenchmark https://developer.android.com/topic/performance/benchmarking/macrobenchmark-overview. Sem promessa após force-stop nem serviços contínuos sem evidência.
E: preservar R85/PRE-APK/TS/Emulator/Chromium/build, REV E/F, A01–A13. Autonomia transversal de legado/visual sem perda funcional. HOLD merge/publicação até certificação independente.
Checkpoint só instrumentação e documentação. Nenhuma alteração de Rules, dados, dependências ou serviços produtivos.

## RES01 — retenção do diário de confirmação
Laboratório 48833544448, search-and-regression SUCCESS, comprovou 40/55 pendências retidas e 0/1 pendência anterior a sete dias. Baseline 8.000 entregas: busca P50 0,799 ms / P95 9,9204 ms / P99 10,251 ms; serialização sintética P50 3,7745 ms. Sem ganho atribuível ao checkpoint só de instrumentação. Android falhou na obtenção de dependências Maven HTTP 429, não no código; gate permanece obrigatório.
Correção: limite de 40 e expiração de sete dias aplicados somente aos recibos encerrados/revisados; pendentes/não verificadas sobrevivem idade, volume e ajuste de relógio. Revisão humana mantém sua semântica; não reenvia, não confirma servidor. Testes R230 ampliados para 55 tentativas persistidas, ACK da primeira, reinício e revisão. Mantido schema/namespace anterior. Limites: não recupera recibos já perdidos pela B725; indisponibilidade/quota do storage e concorrência entre abas ainda exigem investigação; não é uma fila durável de payload.

## PERF02/PERF06 — trabalho local redundante
Laboratório 48835297789: PRE-APK 378/378, Emulator e build isolado SUCCESS, diário 55/55 e 1/1 pendência antiga preservados; Chromium ainda em execução na consulta. Novo checkpoint: adapter Zustand mantém chave, JSON, sincronismo e semântica originais; suprime somente escrita quando bytes reais do storage já são idênticos. Teste com middleware real e storage instrumentado verifica 100 atualizações efêmeras, reidratação, mudança externa, remoção de chave e erros. Não reduz serialização e adiciona leitura: benefício de latência física ainda não demonstrado; não alegar redução de I/O Firebase. Busca elimina dupla pontuação redundante de identificadores e materializa detalhe/horário após ranking e cap; mesmos scores, desempates e relações. Comparação com B725 ampliada a escopos, limites e buscas amplas/temporais. Sem alterações de UI ou autoridade de dados. Certificação do novo SHA pendente.
