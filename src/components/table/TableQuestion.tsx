import { CompassRose } from "@/components/Icons";
import { curly } from "@/lib/typeset";

/**
 * This week's question from Leah, pinned at the Table. It sits above the posts on a phone and
 * beside them on a wide screen, so `where` says which of the two this one is (the other is hidden).
 * On a page of its own (Leah's look at a week before it arrives) it always shows.
 */
export function TableQuestion({ question, where }: { question: string; where: "top" | "side" | "page" }) {
  const id = where === "top" ? "question-top" : "question";
  return (
    <section className={`card card--navy question-card question-card--${where}`} aria-labelledby={id}>
      <CompassRose />
      <p className="label" id={id}>
        This week&apos;s question from Leah
      </p>
      <p className="quote">{curly(question)}</p>
      <p className="small" style={{ margin: "12px 0 0", color: "rgba(251,248,242,0.7)" }}>
        Answer at the Table, or just sit with it this week.
      </p>
    </section>
  );
}
