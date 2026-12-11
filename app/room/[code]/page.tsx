import TasgameApp from "@/components/TasgameApp";
export const dynamic = "force-dynamic";
export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <TasgameApp initialRoomCode={code.toUpperCase()} />;
}
