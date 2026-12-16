import { Document, Page, renderToBuffer, Text } from "@react-pdf/renderer";
import { createElement } from "react";
import { describe, expect, it } from "vitest";

describe("PDF rendering on the server", () => {
  it("renders a one-line document to a PDF buffer", async () => {
    const element = createElement(
      Document,
      null,
      createElement(Page, null, createElement(Text, null, "Hello")),
    );

    const buffer = await renderToBuffer(element);

    expect(buffer.subarray(0, 4).toString("latin1")).toBe("%PDF");
  });
});
