import { Fragment, type ReactNode } from 'react';
import { parseMarkdown, type Block, type Inline } from '../core/markdown';

function renderInline(nodes: Inline[]): ReactNode {
  return nodes.map((node, i) => {
    switch (node.kind) {
      case 'text':
        return <Fragment key={i}>{node.text}</Fragment>;
      case 'strong':
        return <strong key={i} className="font-semibold text-white">{renderInline(node.children)}</strong>;
      case 'em':
        return <em key={i}>{renderInline(node.children)}</em>;
      case 'link':
        return (
          <a key={i} href={node.href} target="_blank" rel="noreferrer" className="break-all text-emerald-400 underline">
            {node.text}
          </a>
        );
    }
  });
}

function renderBlocks(blocks: Block[]): ReactNode {
  return blocks.map((block, i) => {
    switch (block.kind) {
      case 'heading':
        return <h3 key={i} className="pt-2 text-lg font-semibold">{renderInline(block.children)}</h3>;
      case 'paragraph':
        return <p key={i}>{renderInline(block.children)}</p>;
      case 'list': {
        const items = block.items.map((item, j) => (
          <li key={j} className="space-y-2">
            <span>{renderInline(item.children)}</span>
            {renderBlocks(item.blocks)}
          </li>
        ));
        return block.ordered ? (
          <ol key={i} start={block.start} className="list-decimal space-y-2 pl-5">{items}</ol>
        ) : (
          <ul key={i} className="list-disc space-y-2 pl-5 marker:text-slate-500">{items}</ul>
        );
      }
    }
  });
}

/** Renders cues as React elements only; nothing is ever inserted as HTML. */
export function Markdown({ source }: { source: string }) {
  return <div className="space-y-3 break-words leading-relaxed text-slate-200">{renderBlocks(parseMarkdown(source))}</div>;
}
