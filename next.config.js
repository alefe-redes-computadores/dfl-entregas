/** @type {import('next').NextConfig} */
const { execFileSync } = require('node:child_process');
// Each PWA/APK build embeds its own Git revision, never a claimed APK update.
const buildRevision = () => {
  const provided = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '';
  if (/^[0-9a-f]{40}$/i.test(provided)) return provided.toLowerCase();
  try {
    const revision = execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:1800}).trim();
    if (/^[0-9a-f]{40}$/i.test(revision)) return revision.toLowerCase();
  } catch { /* Build without Git metadata remains explicitly unknown. */ }
  return 'unknown';
};
// Homologação web (dfl-finance): o navegador só conecta no próprio site e no Google/Firebase, então nenhuma
// chamada alcança a produção; as rotas de servidor apontam para a própria HML. Produção e APK não mudam.
const hmlWeb = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === 'dfl-finance' && process.env.DFL_STATIC_EXPORT !== '1';
const hmlOrigin = () => process.env.NEXT_PUBLIC_DFL_SERVER_ORIGIN
  || `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || 'dfl-entregas-tracking-hml.vercel.app'}`;
const hmlCsp = () => ["connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://brasilapi.com.br data: blob:",
  process.env.NEXT_PUBLIC_DFL_EMULATOR === '1' ? ' http://127.0.0.1:9098 http://127.0.0.1:8094' : '',
  "; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.googleusercontent.com",
  "; media-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'"].join('');
const nextConfig = {
  env: { NEXT_PUBLIC_DFL_RELEASE_SHA: buildRevision(),
    // Mesmo perfil da APK candidata (Epoch1/FIN01 ligados), só na HML web.
    ...(hmlWeb ? { NEXT_PUBLIC_DFL_SERVER_ORIGIN: hmlOrigin(), NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1: 'true', NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED: 'true' } : {}) },
  ...(hmlWeb ? { async headers() { return [{ source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: hmlCsp() }] }]; } } : {}),
  ...(process.env.DFL_STATIC_EXPORT === '1'
    ? { output: 'export' }
    : {}),
  images: {
    unoptimized: true,
  },
};

module.exports = nextConfig;
