import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { TableRoom } from "@/components/table/TableRoom";

export const metadata: Metadata = { title: "The Table" };

export default async function TablePage() {
  const me = await requireMember();
  return <TableRoom me={me} roomKey={null} />;
}
