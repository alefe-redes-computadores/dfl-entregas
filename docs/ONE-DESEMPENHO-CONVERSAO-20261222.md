# Desempenho e experiência: conversão em ganhos medidos (22/12/2026)

Determinação do proprietário: reduzir complexidade é meio; todo ganho alegado precisa de medição antes e depois em cenário representativo e móvel. Menos linhas não prova desempenho.

## Método
Build estático de produção (sem rotas de servidor), Chromium 390×844 com CPU 4× mais lenta, emulador Firebase local, dados fictícios: 2.891 entregas, 120 clientes, 40 rotas (estado salvo de 1,44 milhão de caracteres). Reabertura do app já com dados no aparelho. Antes = `76c9eb77`. Scripts de medição ficaram na sessão, não no repositório.

## Achados
1. O código das telas quase não aparece no perfil de CPU; o tempo ocupado é do Firestore (cache IndexedDB).
2. O estado operacional inteiro era serializado 4 vezes por reabertura.
3. **Risco de perda:** com o armazenamento do aparelho cheio, `set()` lançava exceção depois de atualizar a tela e o envio ao servidor não rodava (reproduzido com o zustand real). Pelo tamanho medido (~500 caracteres por entrega) e o limite comum de ~5 milhões, a ordem de grandeza é de 10 mil entregas; o limite do aparelho físico não foi medido.

## Correções
- `lib/store/operationalPersistStorage.ts`: armazenamento cheio preserva a cópia anterior, não interrompe a ação e mostra aviso; estado persistido igual não é reserializado.
- Sincronização sem novidade mantém as mesmas listas (`keepUnchanged`).

## Resultado (15 reaberturas intercaladas; medianas)
| Tela | Conteúdo visível | Bloqueio da interface | Maior travada |
|---|---|---|---|
| Início | 906 → 930 ms (sem mudança) | 521 → 490 ms (sem mudança) | 253 → 241 ms |
| Pedidos | 927 → 782 ms | 619 → 388 ms | 270 → 210 ms |
| Mais | 778 → 686 ms | 495 → 304 ms | 221 → 199 ms |

Serializações grandes por reabertura: 4 → 1.

## O que continua aberto
- Guardar o estado operacional em IndexedDB em vez de `localStorage`: remove o teto e a serialização síncrona. Exige migração cuidadosa de dados locais e do arquivamento financeiro; é o próximo passo estrutural.
- Quase toda tela baixa 340–500 KB de JavaScript no primeiro acesso (Firestore, Auth, store). No APK os arquivos são locais; no PWA pesa.
- Documentos relidos pela janela incremental de 5 minutos ainda trocam de referência.
- Primeira abertura em aparelho novo e aparelho físico não foram medidos.
