import type { ReactNode } from "react";

/** Minimal inline markdown: **bold**, *italic*. Escapes HTML. */
export function renderSimpleMarkdown(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let key = 0;
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("**", i)) {
      const end = text.indexOf("**", i + 2);
      if (end !== -1) {
        parts.push(<strong key={key++}>{text.slice(i + 2, end)}</strong>);
        i = end + 2;
        continue;
      }
    }
    if (text[i] === "*" && text[i + 1] !== "*") {
      const end = text.indexOf("*", i + 1);
      if (end !== -1) {
        parts.push(<em key={key++}>{text.slice(i + 1, end)}</em>);
        i = end + 1;
        continue;
      }
    }
    const nextBold = text.indexOf("**", i);
    const nextItal = text.indexOf("*", i);
    let next = text.length;
    if (nextBold !== -1) next = Math.min(next, nextBold);
    if (nextItal !== -1) next = Math.min(next, nextItal);
    if (next > i) {
      parts.push(text.slice(i, next));
      i = next;
    } else {
      parts.push(text[i]);
      i += 1;
    }
  }
  return parts;
}