import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { parseInline, parseRichText, RichText } from "./rich-text";

const html = (text: string, streaming = false) => renderToStaticMarkup(createElement(RichText, { text, streaming }));
// The markup inside the wrapper <div>, without the class names
const inner = (text: string, streaming = false) =>
  html(text, streaming)
    .replace(/^<div[^>]*>|<\/div>$/g, "")
    .replace(/ class="[^"]*"/g, "");

describe("parseInline", () => {
  it("reads bold, italic, italic inside bold, and keeps stray stars as text", () => {
    expect(parseInline("un **gros** et *petit* mot")).toEqual([
      { type: "text", text: "un " },
      { type: "strong", children: [{ type: "text", text: "gros" }] },
      { type: "text", text: " et " },
      { type: "em", children: [{ type: "text", text: "petit" }] },
      { type: "text", text: " mot" },
    ]);
    expect(parseInline("**très *bien* joué**")).toEqual([
      {
        type: "strong",
        children: [{ type: "text", text: "très " }, { type: "em", children: [{ type: "text", text: "bien" }] }, { type: "text", text: " joué" }],
      },
    ]);
    expect(parseInline("5 * 3 * 2 et ** rien **")).toEqual([{ type: "text", text: "5 * 3 * 2 et ** rien **" }]);
  });

  it("keeps only the label of a Markdown link", () => {
    expect(parseInline("Va sur [ton profil](https://evil.example/x) maintenant")).toEqual([{ type: "text", text: "Va sur ton profil maintenant" }]);
  });

  it("while streaming, shows an unclosed marker as its style and hides a lone trailing star", () => {
    expect(parseInline("Voici **le plan", true)).toEqual([
      { type: "text", text: "Voici " },
      { type: "strong", children: [{ type: "text", text: "le plan" }] },
    ]);
    expect(parseInline("Voici **", true)).toEqual([{ type: "text", text: "Voici " }]);
    expect(parseInline("Voici **", false)).toEqual([{ type: "text", text: "Voici **" }]);
  });
});

describe("parseRichText", () => {
  it("splits paragraphs on blank lines and keeps single line breaks", () => {
    expect(parseRichText("Salut !\nÇa va ?\n\nOn y va.")).toEqual([
      { type: "paragraph", lines: [[{ type: "text", text: "Salut !" }], [{ type: "text", text: "Ça va ?" }]] },
      { type: "paragraph", lines: [[{ type: "text", text: "On y va." }]] },
    ]);
  });

  it("reads bullet and numbered lists, keeps the first number and joins items split by blank lines", () => {
    const blocks = parseRichText("Plan :\n1. Échauffement\n\n2. Corps\n3. Retour au calme\n- eau\n* sommeil");
    expect(blocks.map((block) => block.type)).toEqual(["paragraph", "list", "list"]);
    expect(blocks[1]).toMatchObject({ type: "list", ordered: true, start: 1 });
    expect(blocks[1].type === "list" && blocks[1].items).toHaveLength(3);
    expect(blocks[2]).toMatchObject({ type: "list", ordered: false });
    expect(parseRichText("3. trois\n4. quatre")[0]).toMatchObject({ ordered: true, start: 3 });
  });

  it("attaches an indented line to its list item and treats titles as bold lines", () => {
    const [heading, list] = parseRichText("### Ce soir\n- Poulet\n  avec du riz");
    expect(heading).toEqual({ type: "heading", content: [{ type: "text", text: "Ce soir" }] });
    expect(list).toEqual({
      type: "list",
      ordered: false,
      start: 1,
      items: [[[{ type: "text", text: "Poulet" }], [{ type: "text", text: "avec du riz" }]]],
    });
  });
});

describe("RichText", () => {
  it("renders safe React elements", () => {
    expect(inner("**Bravo** !\n- un\n- deux\n\n2. b\n3. c")).toBe(
      "<p><strong>Bravo</strong> !</p><ul><li>un</li><li>deux</li></ul><ol start=\"2\"><li>b</li><li>c</li></ol>",
    );
  });

  it("never renders HTML or links from the text", () => {
    const markup = html("<img src=x onerror=\"alert(1)\"> <a href=\"javascript:void(0)\">clic</a> [ici](javascript:void) https://x.y");
    expect(markup).not.toMatch(/<(img|a|script)[\s>]/);
    expect(markup).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(markup).toContain(" ici https://x.y");
    expect(markup).not.toContain("javascript:void)");
  });

  it("renders the line being written without its dangling stars", () => {
    expect(inner("Bien joué\n**Étape", true)).toBe("<p>Bien joué<br/><strong>Étape</strong></p>");
  });
});
