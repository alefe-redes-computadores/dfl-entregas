# DFL Entregas — relatório terminal (25/12/2026)

Mandatos: MASTER GOLD, Parallel Homologation, Surface Coverage, Ligeiro (fidelidade e autoridade única), Iconografia semântica, Mais & Loja.

**Situação em uma frase:** candidata certificada em laboratório e CI, publicada na HML e com APK principal assinado; homologação independente e física, merge e produção continuam pendentes.

## Identidade

| Item | Valor |
|---|---|
| SHA da candidata (Web HML e APK) | `a4c70a87ed6c3d2e3b9995cf22e3d1e8ccdd1ec0` (código igual a `0f77b7b1`) |
| Web HML | `dfl-entregas-tracking-hml.vercel.app`, SHA conferido em `/api/system/release` |
| APK | #758, `versionCode` 758, run 51827484205 |
| Perfil | Epoch1 e FIN01 ligados; servidor de produção |
| Certificado (SHA-256) | `23EC9C8D4D153AB0F5D99DA3E36519A51BD1D3F116357CFCEE2C7F0826130CFB` (o mesmo dos anteriores) |
| Tamanho | 28 MB (pacote do GitHub: 27.416.475 bytes, `sha256:ecf19ed8ee8d6624da80867f2b8f2d0cdc3a036057c5c50c42f8bc4a63600a6d`) |
| SHA-256 do arquivo `.apk` | `6f8f0a28ce6c1266d2f3fc13607b25ad40c765873691e4d67df301ba3759bb18` (28.425.380 bytes) |
| PR #33 | aberta, sem merge; `main` e produção não alteradas |

A primeira tentativa do APK falhou antes de compilar (repositório Maven recusou por excesso de pedidos); a repetição do mesmo SHA passou.

## Evidências

- Suíte local completa: aprovada.
- Laboratório de navegador local, 320 a 430 px: aprovado.
- CI do SHA publicado: verificação de regressão, Chromium, emulador Firestore e export estático aprovados.
- Capturas a 320 px das telas alteradas; fim da rolagem livre da barra inferior em 20 telas.
- Assinatura e perfil conferidos pela própria esteira no APK final.
- Não medido: desempenho. Não feito: aparelho físico.

## Instalar para homologar

- Instala por cima do app atual (mesmo identificador e certificado, versão maior); os dados locais permanecem.
- **Não é ambiente de teste:** usa o banco de produção. O que for lançado ou alterado vale de verdade.
- Voltar para uma versão anterior exige desinstalar, o que apaga os dados locais do aparelho. Antes de instalar, sincronize e confira que não há operação sem confirmação.

## Cobertura e pendências

- Telas e estados: `docs/ONE-MATRIZ-COBERTURA-20261225.md` (há modais e um estado sem captura).
- Ligeiro L01–L28, item a item: `docs/ONE-CONTINUIDADE.md`. L05, L18, L23, L27 e L28 não implementados; vários parciais.
- Cenários para o Muse: `docs/ONE-MUSE-CENARIOS-CANDIDATA-20261225.md`.
- APK de homologação (`.hml`): faltam as configurações `DFL_HML_*`.
- Homologação independente, homologação física, merge e produção dependem de você.
