import { CompassRose } from "@/components/Icons";

/** A course's cover: one of Leah's four tones, the title, and her compass mark. */
export function CourseCover({
  title,
  tone,
  kicker = "Course",
  size = "md",
  as: Tag = "div",
}: {
  title: string;
  tone: string;
  kicker?: string;
  size?: "sm" | "md" | "lg";
  as?: "div" | "h2";
}) {
  return (
    <div className={`cover course-cover course-cover--${size} cover--${tone}`} aria-hidden={Tag === "div" ? true : undefined}>
      <span className="cover-kicker">{kicker}</span>
      <Tag className="cover-title">{title}</Tag>
      <CompassRose className="cover-mark" />
    </div>
  );
}
