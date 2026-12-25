import { Fragment } from "react";

/**
 * Renders the model's light markdown safely: **bold**, headings and "* " / "- " bullets.
 * No HTML is ever injected; everything else stays plain text.
 */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => {
        const heading = /^\s*#{1,6}\s+(.+)$/.exec(line)?.[1];
        if (heading)
          return (
            <Fragment key={i}>
              <strong className="font-semibold text-fg">{heading.replace(/\*\*/g, "")}</strong>
              {"\n"}
            </Fragment>
          );
        const bullet = /^\s*[*-]\s+/.test(line);
        const body = line.replace(/^\s*[*-]\s+/, "");
        const parts = body.split(/\*\*(.+?)\*\*/g).map((p, j) =>
          j % 2 ? (
            <strong key={j} className="font-semibold text-fg">
              {p}
            </strong>
          ) : (
            <Fragment key={j}>{p.replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|$|[.,;:])/g, "$1$2")}</Fragment>
          ),
        );
        return bullet ? (
          <span key={i} className="flex gap-2">
            <span aria-hidden>•</span>
            <span>{parts}</span>
            {"\n"}
          </span>
        ) : (
          <Fragment key={i}>
            {parts}
            {"\n"}
          </Fragment>
        );
      })}
    </>
  );
}
