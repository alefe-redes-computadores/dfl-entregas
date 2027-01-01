/** A homologação web é protegida pela Vercel: chamada ao próprio app sem o cookie é desviada para o login e o
 * navegador acusa "Failed to fetch". Só ali o cookie da mesma origem acompanha; a autorização segue no Bearer.
 * Produção e app nativo continuam sem cookie. */
import { Capacitor } from '@capacitor/core';
import { isIsolatedEnvironment } from '@/lib/environment-isolation';

export const clientCredentials = (isolated = isIsolatedEnvironment, native = Capacitor.isNativePlatform()): RequestCredentials =>
  isolated && !native ? 'same-origin' : 'omit';
