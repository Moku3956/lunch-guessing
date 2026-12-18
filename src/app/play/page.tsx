import GameScreen from "@/features/game/GameScreen";

export default async function PlayPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { scenario } = await searchParams;
  return <GameScreen scenario={typeof scenario === "string" ? scenario : undefined} />;
}
