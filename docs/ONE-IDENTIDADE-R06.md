# Identidade visual ONE R06 (Signature Edition) — DFL Entregas

Determinação do proprietário (23/12/2026, "ONE — ABSOLUTE VISUAL IDENTITY INTEGRATION GOLD"). Os masters são autoridade visual obrigatória: não redesenhar nem reinterpretar. Manual e mandato do pacote em `brand/r06/`.

## Regras de uso

- Assinatura do Entregas: `#38BDF8`. Marfim `#F5F3ED`, grafite `#12151A`, raio 27/120. Sem moldura branca.
- Fundo escuro (login, abertura, carregamento): `public/brand/dfl-entregas-dark.png`. Imagens compartilhadas e PWA "any": `dfl-entregas.png`.
- Maskable, adaptativo Android e Apple touch: fundo marfim integral com a arte na área segura; nunca o PNG arredondado como maskable.
- Notificação e ícone monocromático: silhueta branca "DFL".
- Favicon: "DFL" + barra azul, sem o subtítulo (ilegível em 16–48 px).
- HML mantém o selo "HML".

Masters SVG em `brand/r06/entregas/`. Variantes: `node scripts/generate-brand-r06.cjs` (saídas versionadas). Android: `scripts/apply-android-brand-r06.cjs [--hml]`. Proteção: `scripts/test-brand-r06.cjs`.

## Recursos substituídos

`dfl-entregas-icon-master.png`, `scripts/generate-brand-assets.py`, `assets/hml/icon*.png`, a geração por `@capacitor/assets` nos dois workflows e o ícone de notificação (furgão). Caches: `?v=3`, service worker v7. Cor de notificação: `#F59E0B` → `#38BDF8`.

## Preservado

`appId`, assinatura, sessão, armazenamento, dados e contratos. Nenhum manifesto Android alterado.

## Pendente de certificação

- APK não foi compilado daqui: os recursos foram aplicados num projeto Capacitor gerado localmente.
- Launcher no Samsung S24 Ultra, máscaras, ícone temático, notificação real, splash do Android 12 e atualização in-place: homologação física.
- Ícones já instalados (PWA e atalhos) podem continuar antigos até o sistema renová-los.
- Fora deste repositório: Da Família Lanches e DFL COMMAND (Site), DFL Finance (`dfl-finance`) e ONE VAULT (`vault-app`). COMMAND e VAULT pedem confirmação visual do proprietário antes de publicar.

## Abertura animada

`BrandOpening` usa a geometria do master: entrada curta e, enquanto o app carrega de verdade, a barra da assinatura indica o carregamento. Sem espera artificial; respeita movimento reduzido. Usada na abertura, no carregamento e no login onde houver.

## Continuidade (23/12/2026, mandatos "Integration & Continuity" e "Execution Continuity & Succession")

- Android: splash do sistema, janela e WebView em `#09090B`. Build web aberto localmente: abertura → login sem clarão, movimento reduzido respeitado. Splash nativo não executado (sem SDK/emulador).
- "ONE VAULT" é o nome de exibição autorizado. DFL COMMAND só nas notificações administrativas do Site; a abertura do Admin do Site, se feita, usa Da Família Lanches.
- Branches `claude/epic-fermat-is4y8s`: Finance e VAULT sem PR; não há sessão executora deles visível, a passagem está no `docs/ONE-IDENTIDADE-R06.md` de cada um. Site é do outro executor.
- Pendente: homologação física S24 Ultra (ícones, notificação, abertura nativa, atualização in-place); sem APK só visual.
