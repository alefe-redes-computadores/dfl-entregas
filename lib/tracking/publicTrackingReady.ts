/** DFL BOT 360: read-only public readiness before an irreversible tracking grant.
 * No credentials, token, phone, order ID, redirects or durable side effects.
 * No cache: the next eligible operation resumes automatically when DNS/TLS and
 * the canonical tracking page recover. This is not a provider receipt.
 */
import 'server-only';
import { refusedByIsolation } from '@/lib/environment-isolation';
const canonical='https://dafamilialanches.com.br/acompanhar';
export async function publicTrackingReady(probe:typeof fetch=fetch):Promise<boolean>{
  if(refusedByIsolation(canonical))return false;
  try {
    const response=await probe(canonical,{method:'HEAD',cache:'no-store',
      redirect:'error',credentials:'omit',signal:AbortSignal.timeout(2500)});
    return response.status===200&&response.headers.get('x-dfl-tracking-public-ready')==='v1';
  } catch {return false;}
}
