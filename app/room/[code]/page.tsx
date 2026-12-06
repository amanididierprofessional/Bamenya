import BamenyaApp from "@/components/BamenyaApp";
export const dynamic = "force-dynamic";
export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <BamenyaApp initialRoomCode={code.toUpperCase()} />;
}
