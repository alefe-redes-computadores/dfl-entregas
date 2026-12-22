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

## O que o IndexedDB não resolve
- Também tem cota e pode falhar; o aviso continua.
- A gravação é assíncrona: encerrar o app no mesmo instante de uma mudança pode perder a última cópia local.
  A escrita no Firestore não depende dela; preferências e `ifoodPendingConfirmations` dependem.
- Voltar à versão anterior **sem internet** (só na web) mostra listas vazias até reconectar.
- Duas abas na web podem deixar registros órfãos no banco, invisíveis ao app.
- Falta conferir em aparelho físico (WebView do APK), junto com a homologação.
