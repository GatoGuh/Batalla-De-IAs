import { DebateStage } from "@/components/debate-stage"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  // "/?prueba" abre también el modo de prueba de las 28 expresiones.
  const params = await searchParams
  return <DebateStage demo={"prueba" in params} />
}
