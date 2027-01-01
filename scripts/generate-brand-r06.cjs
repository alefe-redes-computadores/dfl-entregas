#!/usr/bin/env node
// Deriva todas as variantes da identidade ONE R06 a partir dos masters SVG (brand/r06/entregas).
// Uso local, com Playwright: `node scripts/generate-brand-r06.cjs`. As saídas são versionadas;
// o CI não gera imagens, só confere (scripts/test-brand-r06.cjs) e copia para o projeto Android.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'brand/r06/entregas', name), 'utf8');
const inner = svg => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect width="120" height="120"[^>]*\/>/, '');

const IVORY = '#F5F3ED', BLUE = '#38BDF8', INK = '#12151A', APP_DARK = '#09090b';
const art = inner(read('icone-marfim.svg'));           // composição oficial, sem o fundo
const artDark = inner(read('master-dark-transparente.svg'));
const letters = inner(read('notificacao.svg'));         // silhueta branca DFL

const svg = (size, body, box = '0 0 120 120') => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}">${body}</svg>`;
const scaled = (factor, body) => `<g transform="translate(60 60) scale(${factor}) translate(-60 -60)">${body}</g>`;
const plate = radius => `<rect width="120" height="120" rx="${radius}" fill="${IVORY}"/>`;

// Favicon: sem o subtítulo (ilegível abaixo de 48 px), letras maiores e a barra azul que distingue o Entregas.
const dfl = art.match(/<path[^>]*\/><path[^>]*\/>/)[0];
const favicon = `${plate(27)}<g fill="${INK}" transform="translate(61.5 52) scale(1.12) translate(-61.5 -48.5)">${dfl}</g><rect x="34" y="88" width="52" height="10" rx="5" fill="${BLUE}"/>`;

const HML_BADGE = '<rect x="38" y="84.5" width="44" height="15" rx="7.5" fill="#F59E0B"/><text x="60" y="95.6" font-family="Arial,sans-serif" font-size="10" font-weight="700" text-anchor="middle" fill="#12151A">HML</text>';

// Canto arredondado oficial: 27/120. Máscara adaptativa/maskable: fundo integral e arte na área segura.
const variants = {
  'public/icon-192.png': [192, plate(27) + art],
  'public/icon-512.png': [512, plate(27) + art],
  'public/brand/dfl-entregas.png': [512, plate(27) + art],
  'public/brand/dfl-entregas-dark.png': [512, artDark, '14 14 92 100'],
  'public/icon-maskable-192.png': [192, plate(0) + scaled(0.86, art)],
  'public/icon-maskable-512.png': [512, plate(0) + scaled(0.86, art)],
  'public/apple-touch-icon.png': [180, plate(0) + art],
  'public/favicon-64.png': [64, favicon],
};

function ico(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size, at); header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(data.length, at + 8); header.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...pngs.map(p => p.data)]);
}

// Sobreposição completa de recursos Android (copiada por scripts/apply-android-brand-r06.cjs).
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const SPLASHES = { 'drawable': [480, 320],
  'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800], 'drawable-port-xhdpi': [720, 1280], 'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920],
  'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480], 'drawable-land-xhdpi': [1280, 720], 'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280] };
const circle = `<circle cx="60" cy="60" r="60" fill="${IVORY}"/>`;
const ANDROID = {
  'assets/android/r06/res': { legacy: plate(27) + art, round: circle + scaled(0.9, art), foreground: scaled(0.68, art), splash: artDark },
  'assets/hml/r06/res': { legacy: plate(27) + art + HML_BADGE, round: circle + scaled(0.82, art + HML_BADGE), foreground: scaled(0.66, art + HML_BADGE), splash: artDark + HML_BADGE },
};
const ADAPTIVE = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;

/** Vetor Android (108 dp adaptativo ou 24 dp de notificação) com a silhueta DFL centrada. */
function vector(size, scale) {
  const paths = [...letters.matchAll(/ d="([^"]+)"/g)].map(m => m[1]);
  const move = (size / 2 - 61.5 * scale).toFixed(3), lift = (size / 2 - 60.5 * scale).toFixed(3);
  return `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp"
    android:height="${size}dp"
    android:viewportWidth="${size}"
    android:viewportHeight="${size}">
    <group android:scaleX="${scale}" android:scaleY="${scale}" android:translateX="${move}" android:translateY="${lift}">
        <group android:translateY="12">
${paths.map(d => `            <path android:fillColor="#FFFFFFFF" android:fillType="evenOdd" android:pathData="${d}" />`).join('\n')}
        </group>
    </group>
</vector>
`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const render = async (size, body, box) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg(size, body, box)}`);
    return page.screenshot({ omitBackground: true });
  };
  const write = (file, data) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), data); };
  for (const [file, [size, body, box]] of Object.entries(variants)) write(file, await render(size, body, box));
  const small = [];
  for (const size of [16, 32, 48]) small.push({ size, data: await render(size, favicon) });
  write('public/favicon.ico', ico(small));
  for (const [dir, parts] of Object.entries(ANDROID)) {
    for (const [density, factor] of Object.entries(DENSITIES)) {
      write(`${dir}/mipmap-${density}/ic_launcher.png`, await render(48 * factor, parts.legacy));
      write(`${dir}/mipmap-${density}/ic_launcher_round.png`, await render(48 * factor, parts.round));
      write(`${dir}/mipmap-${density}/ic_launcher_foreground.png`, await render(108 * factor, parts.foreground));
    }
    for (const [folder, [width, height]] of Object.entries(SPLASHES)) {
      const logo = Math.round(Math.min(width, height) * 0.5);
      await page.setViewportSize({ width, height });
      await page.setContent(`<style>html,body{margin:0;height:100%;background:${APP_DARK}}body{display:grid;place-items:center}</style>${svg(logo, parts.splash)}`);
      write(`${dir}/${folder}/splash.png`, await page.screenshot());
    }
  }
  write('assets/android/r06/res/mipmap-anydpi-v26/ic_launcher.xml', ADAPTIVE);
  write('assets/android/r06/res/mipmap-anydpi-v26/ic_launcher_round.xml', ADAPTIVE);
  write('assets/android/r06/res/values/ic_launcher_background.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${IVORY}</color>
</resources>
`);
  write('assets/android/r06/res/drawable/ic_launcher_monochrome.xml', vector(108, 0.66));
  write('assets/android/ic_stat_dfl.xml', vector(24, 0.247));
  await browser.close();
  console.log('R06: identidade gerada.');
})().catch(error => { console.error(error); process.exit(1); });
