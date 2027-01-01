import 'server-only';
import { createHmac } from 'node:crypto';
import { adminDb } from '@/lib/integration/server/admin';
import { applyCustomerSignal, type CustomerPreference, type CustomerSignal } from '@/lib/integration/customerSignalPolicy';

const COLLECTION = 'integration_contact_preferences';

/** Desligado por padrão. Sem os três valores o Entregas não lê nem grava nada. */
export function customerSignalsConfig() {
  const secret = process.env.DFL_BOT_REPLIES_SIGNING_SECRET?.trim();
  const pepper = process.env.DFL_BOT_REPLIES_PHONE_PEPPER?.trim();
  return process.env.DFL_BOT_REPLIES_ENABLED === 'true' && secret && pepper ? { secret, pepper } : null;
}

/** O telefone nunca é guardado: só a impressão dele. */
const reference = (phone: string, pepper: string) =>
  adminDb.collection(COLLECTION).doc(createHmac('sha256', pepper).update(phone.replace(/\D/g, '')).digest('hex'));

export async function recordCustomerSignal(signal: CustomerSignal, pepper: string) {
  const ref = reference(signal.phone_e164, pepper);
  await adminDb.runTransaction(async tx => {
    const snap = await tx.get(ref);
    tx.set(ref, applyCustomerSignal(snap.exists ? snap.data() as CustomerPreference : null, signal));
  });
}

/** Quem pediu para não receber fica de fora. Falha de leitura interrompe o envio. */
export async function recipientOptedOut(phone: string): Promise<boolean> {
  const config = customerSignalsConfig();
  if (!config) return false;
  const snap = await reference(phone, config.pepper).get();
  return snap.exists && snap.data()?.opted_out === true;
}
