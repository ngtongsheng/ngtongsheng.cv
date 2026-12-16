import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MessageText } from "./message-text";

function render(text: string): string {
  return renderToStaticMarkup(createElement(MessageText, { text }));
}

describe("MessageText", () => {
  it("renders basic markdown", () => {
    expect(render("**bold** and *soft*")).toBe(
      "<p><strong>bold</strong> and <em>soft</em></p>",
    );
  });

  it("drops raw HTML", () => {
    const html = render(
      'hello <script>alert(1)</script> <b onclick="x()">hi</b>',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onclick");
    expect(html).not.toContain("<b");
  });

  it("removes images, inline and by reference", () => {
    expect(render("![x](https://evil.example/a.png)")).not.toContain("<img");
    expect(render("![x][r]\n\n[r]: https://evil.example/a.png")).not.toContain(
      "<img",
    );
  });

  it("keeps only the contact email as a link", () => {
    const email = render("[write](mailto:ngtongsheng@gmail.com)");
    expect(email).toContain('<a href="mailto:ngtongsheng@gmail.com">write</a>');

    for (const text of [
      "[site](https://evil.example)",
      "[mail](mailto:someone@else.example)",
      "[x](javascript:alert(1))",
      "<https://evil.example>",
      "https://evil.example",
    ]) {
      expect(render(text)).not.toContain("<a");
    }
    expect(render("[site](https://evil.example)")).toContain("site");
  });
});
