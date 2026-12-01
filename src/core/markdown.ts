// A small markdown subset for cues. It produces data, never HTML, so anything
// unsupported (including raw HTML) simply shows up as text.
import { safeWebUrl } from './url';

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'strong' | 'em'; children: Inline[] }
  | { kind: 'link'; href: string; text: string };

export interface ListBlock {
  kind: 'list';
  ordered: boolean;
  start: number;
  items: ListItem[];
}

export type Block =
  | { kind: 'heading'; children: Inline[] }
  | { kind: 'paragraph'; children: Inline[] }
  | ListBlock;

export interface ListItem {
  children: Inline[];
  blocks: Block[];
}

const INLINE = new RegExp(
  [
    /\*\*(?<strong>[^\s*](?:[^*]*[^\s*])?)\*\*/,
    /\*(?<em>[^\s*](?:[^*]*[^\s*])?)\*/,
    /(?<![\p{L}\p{N}_])_(?<em2>[^\s_](?:[^_]*[^\s_])?)_(?![\p{L}\p{N}_])/u,
    /\[\[(?<wiki>[^\][]+)\]\]/,
    /\[(?<label>[^\][]+)\]\((?<href>[^()\s]+)\)/,
    /(?<bare>https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/,
  ]
    .map((part) => part.source)
    .join('|'),
  'u',
);

export function parseInline(source: string): Inline[] {
  const result: Inline[] = [];
  let rest = source;
  for (let match = INLINE.exec(rest); match; match = INLINE.exec(rest)) {
    if (match.index > 0) result.push({ kind: 'text', text: rest.slice(0, match.index) });
    const { strong, em, em2, wiki, label, href, bare } = match.groups!;
    const emphasis = em ?? em2;
    const url = href ?? bare;
    const safe = url && safeWebUrl(url);
    if (strong) result.push({ kind: 'strong', children: parseInline(strong) });
    else if (emphasis) result.push({ kind: 'em', children: parseInline(emphasis) });
    else if (wiki) result.push({ kind: 'text', text: wiki.split('|').pop()! });
    else if (url && safe) result.push({ kind: 'link', href: safe, text: label ?? url });
    else result.push({ kind: 'text', text: match[0] });
    rest = rest.slice(match.index + match[0].length);
  }
  if (rest) result.push({ kind: 'text', text: rest });
  return result;
}

const LIST_LINE = /^(\s*)(?:[-*+•]|(\d{1,9})[.)])\s+(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const root: Block[] = [];
  /** Open lists, outermost first. */
  let stack: { indent: number; list: ListBlock }[] = [];
  /** Text still being collected, since it may wrap over several lines. */
  let pending: { lines: string[]; target: Inline[] } | undefined;
  let afterBlank = false;

  const flush = () => {
    if (pending) pending.target.push(...parseInline(pending.lines.join(' ')));
    pending = undefined;
  };

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\t/g, '    ').replace(/ /g, ' ');
    const text = line.trim();
    if (!text) {
      flush();
      afterBlank = true;
      continue;
    }
    const wasBlank = afterBlank;
    afterBlank = false;

    const heading = /^#{1,6}\s+(.*)$/.exec(text);
    if (heading) {
      flush();
      stack = [];
      root.push({ kind: 'heading', children: parseInline(heading[1]!) });
      continue;
    }
    if (/^([-*_])(\s*\1){2,}$/.test(text)) {
      flush();
      stack = [];
      continue;
    }

    const listLine = LIST_LINE.exec(line);
    if (listLine) {
      flush();
      const indent = listLine[1]!.length;
      const ordered = listLine[2] !== undefined;
      while (stack.length > 0 && stack.at(-1)!.indent > indent) stack.pop();
      let top = stack.at(-1);
      if (top && indent < top.indent + 2 && top.list.ordered !== ordered) {
        // Switching between bullets and numbers starts a new list in the same parent.
        stack.pop();
        top = stack.at(-1);
      }
      if (!top || indent >= top.indent + 2) {
        const list: ListBlock = { kind: 'list', ordered, start: ordered ? Number(listLine[2]) : 1, items: [] };
        (top ? top.list.items.at(-1)!.blocks : root).push(list);
        top = { indent, list };
        stack.push(top);
      }
      const item: ListItem = { children: [], blocks: [] };
      top.list.items.push(item);
      pending = { lines: [listLine[3]!], target: item.children };
      continue;
    }

    if (pending && !wasBlank) {
      pending.lines.push(text);
      continue;
    }
    const indented = line.length - line.trimStart().length >= 2;
    if (!indented) stack = [];
    const children: Inline[] = [];
    (stack.at(-1)?.list.items.at(-1)?.blocks ?? root).push({ kind: 'paragraph', children });
    pending = { lines: [text], target: children };
  }
  flush();
  return root;
}
