import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { room } from "@/lib/program";
import { TableRoom } from "@/components/table/TableRoom";

export const metadata: Metadata = { title: "The Table" };

export default async function RoomPage({ params }: { params: Promise<{ room: string }> }) {
  const me = await requireMember();
  const { room: key } = await params;
  if (!room(key)) notFound();
  return <TableRoom me={me} roomKey={key} />;
}
