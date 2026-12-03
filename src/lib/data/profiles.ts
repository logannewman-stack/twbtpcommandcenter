import "server-only";
import { sql } from "../db";
import type { ProfileForCharts } from "../meet";

export type ProfileCard = ProfileForCharts & {
  photo_path: string | null;
  ask_me_about: string | null;
  practice: string | null;
};

/** Everyone in the group (not Leah), with whatever they've chosen to answer. */
export async function groupProfiles(): Promise<ProfileCard[]> {
  return sql<ProfileCard[]>`
    select m.id as member_id, m.first_name, m.last_name, m.photo_path,
           p.city, p.state, p.practice, p.birthday_month, p.birthday_day, p.years_in_dentistry, p.kids_count,
           p.candy, p.favorite_color, p.enneagram, p.why_dentistry_themes, p.hardest_part,
           coalesce(p.hardest_part_anonymous, true) as hardest_part_anonymous, p.ask_me_about
    from members m left join profiles p on p.member_id = m.id
    where m.role = 'member' and m.status in ('invited', 'active', 'alumna')
    order by m.first_name, m.last_name`;
}

/** "Ask me about" list for the Table. */
export async function askMeAbout(): Promise<{ first_name: string; member_id: string; ask: string }[]> {
  return sql`
    select m.first_name, m.id as member_id, p.ask_me_about as ask
    from profiles p join members m on m.id = p.member_id
    where p.ask_me_about is not null and p.ask_me_about <> '' and m.status in ('invited', 'active') and m.role = 'member'
    order by p.updated_at desc limit 12`;
}
