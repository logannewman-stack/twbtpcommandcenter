import { Fragment } from "react";

/**
 * Leah's words as she typed them: a blank line starts a new paragraph, a single line break stays
 * a line break, and web addresses become links.
 */
export function Prose({ text, className = "prose" }: { text: string; className?: string }) {
  const paras = text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!paras.length) return null;
  return (
    <div className={className}>
      {paras.map((p, i) => (
        <p key={i}>
          {p.split(/\r?\n/).map((line, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              <Linked text={line} />
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}

function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g);
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer">
            {part.replace(/^https?:\/\/(www\.)?/, "")}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
