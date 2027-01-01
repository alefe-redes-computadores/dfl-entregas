// lib/firebase.ts
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  type Firestore,
} from 'firebase/firestore';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator } from 'firebase/firestore';
import { isIsolatedStaffOrigin } from '@/lib/access/staffOrigin';
import {financialEpochBuild,FINANCIAL_APP_NAME} from '@/lib/operation/financial-epoch';
import {APP_VARIANT,firebaseProjectAllowed} from '@/lib/app-variant';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Variante HML: só o Firebase de homologação (fail-closed; nunca cai em produção).
if(!firebaseProjectAllowed(APP_VARIANT,firebaseConfig.projectId))throw new Error('Variante de homologação exige o Firebase de homologação.');
const appName=financialEpochBuild?FINANCIAL_APP_NAME:'[DEFAULT]';
const app=getApps().some(candidate=>candidate.name===appName)?getApp(appName):initializeApp(firebaseConfig,appName);

/**
 * No navegador/PWA, o Firestore mantém:
 * - documentos lidos;
 * - mutations pendentes;
 * - fila de escrita entre reloads;
 * - reconciliação automática quando a conexão retorna.
 *
 * O try/catch também protege HMR/reinicialização: se a instância já
 * tiver sido criada, reutilizamos getFirestore(app).
 */
const createFirestore = (): Firestore => {
  if (typeof window === 'undefined') {
    return getFirestore(app);
  }

  // Se a inicializacao de memoria falhar no dominio staff, NAO recuar ao cache padrao.
  if (isIsolatedStaffOrigin(window.location.origin)) {
    return initializeFirestore(app, { localCache: memoryLocalCache() });
  }
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    return getFirestore(app);
  }
};

const db = createFirestore();
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
if (process.env.NEXT_PUBLIC_DFL_EMULATOR === '1' && typeof window !== 'undefined') {
  try { connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8094); } catch { /* já conectado (HMR) */ }
}

export {
  app,
  db,
  auth,
  googleProvider,
};
