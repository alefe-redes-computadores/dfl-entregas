/** Variante do aplicativo. A produção é o padrão; a homologação (HML) só existe em build explícito
 * (`NEXT_PUBLIC_DFL_APP_VARIANT=hml`, workflow `apk-hml.yml`) e nunca compartilha identidade, dados nem atualizador com a produção. */
export const HML_FIREBASE_PROJECT_ID = 'dfl-finance' as const;
export const HML_APPLICATION_ID = 'com.dfl.entregas.hml' as const;
export type AppVariant = 'production' | 'hml';
export const parseVariant = (raw: string | undefined): AppVariant => (raw === 'hml' ? 'hml' : 'production');
export const APP_VARIANT: AppVariant = parseVariant(process.env.NEXT_PUBLIC_DFL_APP_VARIANT);
export const isHmlVariant = APP_VARIANT === 'hml';
/** Fail-closed: a variante HML só pode falar com o Firebase de homologação; qualquer outro projeto (ou ausência) é recusado. */
export function firebaseProjectAllowed(variant: AppVariant, projectId: string | undefined): boolean {
  return variant !== 'hml' || projectId === HML_FIREBASE_PROJECT_ID;
}
