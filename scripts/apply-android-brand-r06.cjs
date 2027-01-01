#!/usr/bin/env node
// Copia a identidade R06 já gerada para o projeto Android criado pelo Capacitor.
// Só recursos visuais: não toca em manifesto, applicationId, assinatura ou dados.
// Uso: node scripts/apply-android-brand-r06.cjs [--hml] [pasta res]
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const hml = args.includes('--hml');
const res = path.resolve(args.find(a => !a.startsWith('--')) || path.join(root, 'android/app/src/main/res'));
if (!fs.existsSync(path.join(res, 'mipmap-anydpi-v26'))) { console.error('Projeto Android não encontrado em ' + res); process.exit(1); }

fs.cpSync(path.join(root, 'assets/android/r06/res'), res, { recursive: true });
if (hml) fs.cpSync(path.join(root, 'assets/hml/r06/res'), res, { recursive: true });
// Ícone de exemplo do modelo: sem referência depois da sobreposição.
for (const file of ['drawable-v24/ic_launcher_foreground.xml', 'drawable/ic_launcher_background.xml']) fs.rmSync(path.join(res, file), { force: true });
fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
fs.copyFileSync(path.join(root, 'assets/android/ic_stat_dfl.xml'), path.join(res, 'drawable/ic_stat_dfl.xml'));
// Abertura sem clarão: o splash do sistema e a janela usam o mesmo fundo da primeira tela do app.
const stylesFile = path.join(res, 'values/styles.xml');
let styles = fs.readFileSync(stylesFile, 'utf8');
for (const [name, item] of [
  ['AppTheme.NoActionBarLaunch', '<item name="windowSplashScreenBackground">@color/r06_app_background</item>'],
  ['AppTheme.NoActionBar', '<item name="android:windowBackground">@color/r06_app_background</item>'],
]) {
  const open = new RegExp('<style name="' + name.replace('.', '\\.') + '"[^>]*>');
  if (!open.test(styles)) { console.error('Estilo Android ausente: ' + name); process.exit(1); }
  if (!styles.includes(item)) styles = styles.replace(open, tag => tag + '\n        ' + item);
}
fs.writeFileSync(stylesFile, styles);
console.log('Identidade R06 aplicada' + (hml ? ' (selo HML)' : '') + '.');
