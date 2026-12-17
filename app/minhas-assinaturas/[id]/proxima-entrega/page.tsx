import { PreDeliveryCenter } from "@/components/pre-delivery-center";
import { normalizeLegacyFrequency } from "@/lib/legacy-frequency";

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ciclo?: string; ocorrencia?: string }>;
}) {
  const { id } = await params;
  const { ciclo, ocorrencia } = await searchParams;
  return <PreDeliveryCenter id={id} frequency={normalizeLegacyFrequency(ciclo)} scheduledDate={ocorrencia} />;
}
