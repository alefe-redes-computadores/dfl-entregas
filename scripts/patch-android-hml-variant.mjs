// Variante Android de homologação (DFL Entregas HML). Roda sobre o projeto `android/` recém-gerado pelo Capacitor,
// depois de todos os demais patches. O pacote Java/namespace continua com.dfl.entregas (os patches e plugins
// dependem dele); só a identidade instalável muda: applicationId, nome, esquema de link e URL do app.
import fs from 'node:fs';
export const HML_APPLICATION_ID = 'com.dfl.entregas.hml';
export const HML_APP_NAME = 'DFL Entregas HML';
export const HML_SCHEME = 'dflentregashml';

export function patchGradle(text) {
  if (!/applicationId "com\.dfl\.entregas"/.test(text)) throw new Error('build.gradle sem applicationId esperado.');
  if (!/namespace "com\.dfl\.entregas"/.test(text)) throw new Error('build.gradle sem namespace esperado.');
  return text.replace('applicationId "com.dfl.entregas"', `applicationId "${HML_APPLICATION_ID}"`);
}
export function patchStrings(text) {
  let out = text.replace(/(<string name="app_name">)[^<]*(<\/string>)/, `$1${HML_APP_NAME}$2`)
    .replace(/(<string name="title_activity_main">)[^<]*(<\/string>)/, `$1${HML_APP_NAME}$2`)
    .replace(/(<string name="package_name">)[^<]*(<\/string>)/, `$1${HML_APPLICATION_ID}$2`)
    .replace(/(<string name="custom_url_scheme">)[^<]*(<\/string>)/, `$1${HML_APPLICATION_ID}$2`);
  if (!out.includes(`>${HML_APP_NAME}<`) || !out.includes(`>${HML_APPLICATION_ID}<`)) throw new Error('strings.xml não recebeu a identidade HML.');
  return out;
}
export function patchManifest(text) {
  if (!text.includes('android:scheme="dflentregas"')) throw new Error('Manifesto sem o esquema de link da produção (aplicar o patch da ponte Admin antes).');
  return text.replaceAll('android:scheme="dflentregas"', `android:scheme="${HML_SCHEME}"`);
}
export function patchCapacitorConfig(config, serverClientId) {
  if (!serverClientId || serverClientId === config?.plugins?.GoogleAuth?.serverClientId) throw new Error('Client ID do Google da HML ausente ou igual ao da produção.');
  return { ...config, appName: HML_APP_NAME, plugins: { ...config.plugins, GoogleAuth: { ...config.plugins.GoogleAuth, serverClientId } } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mode = process.argv[2];
  if (mode === 'config') {
    const cfg = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
    fs.writeFileSync('capacitor.config.json', JSON.stringify(patchCapacitorConfig(cfg, process.env.DFL_HML_GOOGLE_SERVER_CLIENT_ID), null, 2) + '\n');
  } else if (mode === 'android') {
    const gradle = 'android/app/build.gradle', strings = 'android/app/src/main/res/values/strings.xml', manifest = 'android/app/src/main/AndroidManifest.xml';
    fs.writeFileSync(gradle, patchGradle(fs.readFileSync(gradle, 'utf8')));
    fs.writeFileSync(strings, patchStrings(fs.readFileSync(strings, 'utf8')));
    fs.writeFileSync(manifest, patchManifest(fs.readFileSync(manifest, 'utf8')));
  } else throw new Error('Uso: patch-android-hml-variant.mjs config|android');
}
