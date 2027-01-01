# Persistência local do estado operacional (22/12/2026)

## Decisão
Zustand continua dono do estado em memória. A cópia no aparelho saiu do `localStorage` (texto único, teto de poucos MB)
para IndexedDB via Dexie 4 (`lib/store/snapshotDatabase.ts`, `lib/store/operationalPersistStorage.ts`).

- **Incremental:** só o bloco do registro alterado é regravado, numa transação por gravação.
- **Blocos, não uma linha por registro:** por dia (`operational_date`, `date` ou `created_at`) ou 16 faixas da identidade.
  Medido no Chromium com 2.939 pedidos e CPU 4×: ler uma linha por registro levou ~130 ms em bloco (`getAll`) e
  250–400 ms chave a chave, contra ~18 ms de um `JSON.parse` único; a reabertura subiu de 845 para 1.198 ms.
- **Índice:** `*ids` localiza qualquer registro. Índice novo só com consulta real que o use.
- **Versões:** `version(1)`. Mudança de formato entra como `version(n).upgrade()`; versão publicada não se edita.
- **Envios ao servidor:** continuam na fila durável do próprio Firestore (`persistentLocalCache`). Não há segunda fila,
  para não criar duas autoridades nem repetição automática (engenharia de retentativas não iniciada).

## Aprendizado do VAULT aplicado
Uma única instância Dexie, evolução só por versão nova, nada apagado sem conferência e testes em `fake-indexeddb`.
Não trazidos: fila própria de sincronização, cofres, tabelas e índices por área.

## Migração
1. Copia, relê e compara coleção a coleção. Se não conferir, descarta a cópia e segue no armazenamento anterior.
2. A origem só é apagada numa abertura seguinte, depois de o banco ser lido.
3. Se uma versão antiga voltar a gravar no `localStorage`, a impressão muda e ela prevalece.
4. Banco já migrado que não abre: aviso na tela, cópia antiga (se houver) só para consulta, nada é gravado.
5. O corte financeiro (Epoch1) arquiva o patrimônio onde ele estiver.

## Evidências
- `scripts/test-one-local-snapshot.cjs` (no pre-apk): cada falha acima, banco cheio, origem corrompida, sem IndexedDB.
- Chromium com emulador, 2.939 pedidos: versão anterior → nova (3 aberturas) → sem servidor → volta à anterior → nova.
  Mesma quantidade e mesma soma de valores em todas as etapas, sem erros de página.
- Reabertura, 15 rodadas intercaladas (mediana): Início 934 → 1.009 ms, Pedidos 892 → 965 ms, dentro da oscilação
  entre rodadas (~100 ms). Primeiro carregamento +33 KB (Dexie).

## Ordem de abertura
A leitura é assíncrona: nada deve escrever estado persistido antes da hidratação. O `AuthGuard` segura as telas
até lá e o adaptador ignora gravações nesse intervalo. Laboratórios que injetam dados precisam esperar o mesmo
(`persist.onFinishHydration`), como o de `test-r85-browser-lab.cjs`.

## Três estados de uma alteração
| Estado | Onde vive | Quem confirma |
|---|---|---|
| Na tela | Zustand | ninguém: não é prova de nada |
| No aparelho | fila do Firestore (autoridade do que não subiu) e cópia Dexie (projeção para abrir rápido) | o banco local |
| No servidor | Firestore | o servidor |

Operações de dinheiro, saída, fechamento, acerto e estoque usam transação: sem servidor falham e não são apresentadas como feitas.
As escritas enfileiráveis aparecem na tela antes da confirmação; enquanto `waitForPendingWrites` não resolve (mais de 2 s),
o app avisa que o servidor ainda não recebeu, inclusive depois de reaberto. O fechamento do turno nos acertos também acusa.

## Encerramento abrupto (medido)
`scripts/test-one-firestore-durability-browser.cjs` (job `chromium`): Chromium com perfil em disco, sem rede, `SIGKILL`.

| Morto depois de | Ficou no aparelho | Chegou ao servidor ao reconectar |
|---|---|---|
| 0 ms | não | não |
| 25, 100, 500 ms | sim | sim |

Lotes nunca ficaram pela metade. A janela de perda é de milissegundos, está dentro do SDK e não é eliminável sem uma
segunda fila, que seria uma autoridade concorrente. Preferências que não existem no servidor (privacidade, tema, alertas)
são gravadas de forma síncrona.

## Recuperação e retorno
- Cópia apagada pelo aparelho: aviso próprio, em vez de parecer aparelho novo. O app pede armazenamento persistente.
- Versão corretiva que volte funções antigas **deve manter `lib/store/`**: assim não há migração reversa.
- Se for preciso instalar uma versão sem essa camada: Diagnóstico → Informações técnicas → "Preparar retorno à versão
  anterior", antes da troca. Se o app novo não abrir, o retorno só tem dados com internet.
- O retorno não ressuscita registros no servidor: as rotinas de abertura só atualizam documentos existentes.

## Hidratação seletiva (avaliada, não adotada)
A leitura completa custa ~250 ms com 2.939 pedidos (CPU 4×). Carregar só os dias recentes exigiria que cálculos de
numeração, financeiro e histórico soubessem que a lista é parcial, e que a gravação por diferença não apagasse o que
não foi lido. O ganho não paga o risco agora; os blocos por dia deixam esse caminho aberto.

## Limites
- IndexedDB também tem cota e pode falhar; o aviso continua.
- Offline, o app não mescla leituras vindas só do cache do Firestore: o que não estiver na cópia local reaparece ao reconectar.
- Duas abas na web: a aba que grava depois de outra mescla em três vias por registro (quem mudou vence; se ambas mudaram, o `updated_at` mais novo; edição vence remoção), numa única transação. Não há mesclagem campo a campo, e a autoridade compartilhada continua sendo o Firestore.
- Falta conferir em aparelho físico (WebView do APK), junto com a homologação.

## Aviso de envio pendente
Só é retirado depois de uma segunda confirmação do Firestore, para uma escrita feita durante a espera não aparecer como enviada. Um rascunho da Caixa sem leitura salva é reaberto como "leitura do pedido" a revisar, com o texto original preservado.
