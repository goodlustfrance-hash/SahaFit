import { Fragment, useMemo } from "react";

import type { ReactNode } from "react";

import { cn } from "@/shared/lib/utils";

/**
 * The light Markdown the coach writes (paragraphs, line breaks, **bold**, *italic*, "- " and "1. " lists, "### titles")
 * turned into React elements. Everything else stays plain text: React escapes it, so HTML in the text is shown as
 * typed and never interpreted, and "[label](url)" keeps only its label (no link ever comes from the model's text).
 */
export type RichInline = { type: "text"; text: string } | { type: "strong"; children: RichInline[] } | { type: "em"; children: RichInline[] };

export type RichBlock =
  | { type: "paragraph"; lines: RichInline[][] }
  | { type: "heading"; content: RichInline[] }
  | { type: "list"; ordered: boolean; start: number; items: RichInline[][][] };

// **bold** (may hold *italic*), then *italic*: a marker opens before a non-space and closes after one ("5 * 3" is text)
const INLINE = /\*\*(?=[^\s*])([\s\S]*?[^\s*])\*\*|\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/;
// While the answer is still streaming: an opener whose closer has not arrived yet
const DANGLING = /(\*\*?)(?=[^\s*])/;
const MARKDOWN_LINK = /\[([^\]\n]+)\]\([^)\n]*\)/g;

const BULLET = /^\s*[-*+•]\s+(.*)$/;
const ORDERED = /^\s*(\d{1,4})[.)]\s+(.*)$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const CONTINUATION = /^\s{2,}\S/;

function pushText(nodes: RichInline[], text: string) {
  if (!text) return;
  const last = nodes[nodes.length - 1];
  if (last?.type === "text") last.text += text;
  else nodes.push({ type: "text", text });
}

/** Inline styles of one line. `open`: the line is the end of an answer still being written. */
export function parseInline(text: string, open = false): RichInline[] {
  const nodes: RichInline[] = [];
  let rest = text.replace(MARKDOWN_LINK, "$1");
  for (let match = INLINE.exec(rest); match; match = INLINE.exec(rest)) {
    pushText(nodes, rest.slice(0, match.index));
    if (match[1] !== undefined) nodes.push({ type: "strong", children: parseInline(match[1]) });
    else nodes.push({ type: "em", children: parseInline(match[2]) });
    rest = rest.slice(match.index + match[0].length);
  }
  if (open && rest) {
    // "**bol" is shown bold at once instead of flashing its stars; a lone trailing "*" waits for the next piece
    const dangling = DANGLING.exec(rest);
    if (dangling) {
      pushText(nodes, rest.slice(0, dangling.index));
      const children = parseInline(rest.slice(dangling.index + dangling[1].length), true);
      nodes.push({ type: dangling[1].length === 2 ? "strong" : "em", children });
      return nodes;
    }
    rest = rest.replace(/\*+$/, "");
  }
  pushText(nodes, rest);
  return nodes;
}

/** Blocks of the text. `streaming`: the text is not complete yet (see parseInline). */
export function parseRichText(text: string, streaming = false): RichBlock[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let lastLine = lines.length - 1;
  while (lastLine > 0 && !lines[lastLine].trim()) lastLine -= 1;

  const blocks: RichBlock[] = [];
  let current: RichBlock | null = null;
  // A blank line ends a paragraph; a list goes on if its next item follows the blank line
  let blank = false;

  lines.forEach((line, index) => {
    const open = streaming && index === lastLine;
    if (!line.trim() || RULE.test(line)) {
      blank = true;
      if (current?.type !== "list") current = null;
      return;
    }
    const bullet = BULLET.exec(line);
    const ordered = bullet ? null : ORDERED.exec(line);
    const item = bullet ?? ordered;
    if (item) {
      const isOrdered = ordered !== null;
      // The text of the item is the last group of either pattern
      const content = parseInline(item[item.length - 1], open);
      if (current?.type === "list" && current.ordered === isOrdered) {
        current.items.push([content]);
      } else {
        current = { type: "list", ordered: isOrdered, start: ordered === null ? 1 : Number(ordered[1]), items: [[content]] };
        blocks.push(current);
      }
      blank = false;
      return;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      if (heading[1]) blocks.push({ type: "heading", content: parseInline(heading[1], open) });
      current = null;
      blank = false;
      return;
    }
    const content = parseInline(line.trim(), open);
    if (current?.type === "list" && !blank && CONTINUATION.test(line)) {
      // An indented line under an item belongs to it
      current.items[current.items.length - 1].push(content);
    } else if (current?.type === "paragraph" && !blank) {
      current.lines.push(content);
    } else {
      current = { type: "paragraph", lines: [content] };
      blocks.push(current);
    }
    blank = false;
  });
  return blocks;
}

function renderInline(nodes: RichInline[]): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === "text") return <Fragment key={index}>{node.text}</Fragment>;
    if (node.type === "strong") {
      return (
        <strong className="font-bold" key={index}>
          {renderInline(node.children)}
        </strong>
      );
    }
    return <em key={index}>{renderInline(node.children)}</em>;
  });
}

function renderLines(lines: RichInline[][]): ReactNode {
  return lines.map((line, index) => (
    <Fragment key={index}>
      {index > 0 && <br />}
      {renderInline(line)}
    </Fragment>
  ));
}

function renderBlock(block: RichBlock, index: number): ReactNode {
  if (block.type === "heading") {
    return (
      <p className="font-black" key={index}>
        {renderInline(block.content)}
      </p>
    );
  }
  if (block.type === "paragraph") return <p key={index}>{renderLines(block.lines)}</p>;
  const items = block.items.map((item, itemIndex) => <li key={itemIndex}>{renderLines(item)}</li>);
  const listClass = "space-y-1 ps-5 marker:font-bold marker:text-amber-600 dark:marker:text-amber-400";
  return block.ordered ? (
    <ol className={cn("list-decimal", listClass)} key={index} start={block.start === 1 ? undefined : block.start}>
      {items}
    </ol>
  ) : (
    <ul className={cn("list-disc", listClass)} key={index}>
      {items}
    </ul>
  );
}

export function RichText({ text, streaming = false, className }: { text: string; streaming?: boolean; className?: string }) {
  const blocks = useMemo(() => parseRichText(text, streaming), [text, streaming]);
  return <div className={cn("space-y-2 break-words [overflow-wrap:anywhere]", className)}>{blocks.map(renderBlock)}</div>;
}
