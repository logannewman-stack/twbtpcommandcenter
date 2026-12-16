import { redirect } from "next/navigation";
import { homeFor, requireMember } from "@/lib/auth";
import { allGroups, groupsFor } from "@/lib/data/groups";

/** Straight to her group (the first, if she's in more than one); Leah goes to her list of groups. */
export default async function GroupsPage() {
  const me = await requireMember({ clients: true });
  if (me.role === "admin") {
    const groups = await allGroups();
    redirect(groups.length === 1 ? `/groups/${groups[0].id}` : "/desk/people#groups");
  }
  const mine = await groupsFor(me);
  redirect(mine.length ? `/groups/${mine[0].id}` : homeFor(me));
}
