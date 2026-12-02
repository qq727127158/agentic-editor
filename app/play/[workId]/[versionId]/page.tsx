import { PlayerApp } from "@/components/player/PlayerApp";

export default async function PlayPage({
  params,
}: {
  params: Promise<{ workId: string; versionId: string }>;
}) {
  const { workId, versionId } = await params;
  return <PlayerApp workId={workId} versionId={versionId} />;
}
