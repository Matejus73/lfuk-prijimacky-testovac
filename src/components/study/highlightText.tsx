import type { ReactNode } from 'react';
import { normalizeLookupText } from '../../utils/studyAskUtils.ts';

export function renderRoundedWordHighlights(text: string, query?: string): ReactNode {
  const q = query?.trim() ?? '';
  if (!text || q.length < 2) return text;
  const needle = normalizeLookupText(q);
  const folded = normalizeLookupText(text);
  const parts: ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  while (cursor < folded.length) {
    const idx = folded.indexOf(needle, cursor);
    if (idx === -1) break;
    const end = Math.min(text.length, idx + needle.length);
    if (idx > cursor) {
      parts.push(text.slice(cursor, idx));
    }
    parts.push(
      <mark key={key++} className="books-word-highlight">
        {text.slice(idx, end)}
      </mark>,
    );
    cursor = end;
  }

  if (parts.length === 0) return text;
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts;
}
