import { notFound } from 'next/navigation';
import { HmlTrackingCenter } from '@/components/hml/HmlTrackingCenter';
import { hmlBuildEnabled } from '@/lib/tracking/hml/policy';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Homologação · Acompanhamento', robots: { index: false, follow: false } };
/** Só existe no ambiente de homologação isolado. Em produção responde 404. */
export default function HmlPage() {
  if (!hmlBuildEnabled(process.env as Record<string, string | undefined>)) notFound();
  return <HmlTrackingCenter />;
}
