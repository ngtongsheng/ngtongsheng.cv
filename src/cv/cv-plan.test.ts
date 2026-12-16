import { renderToBuffer } from "@react-pdf/renderer";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { findBlockedReason } from "@/server/output-rules";
import { GET } from "../app/api/cv/route";
import {
  cvEducation,
  cvHeader,
  cvRoles,
  cvSkills,
  defaultSummary,
} from "./cv-bank";
import { CvDocument } from "./cv-document";
import { defaultPlan, resolvePlan } from "./cv-plan";

const allLines = cvRoles.flatMap((role) => role.lines);

describe("CV plan", () => {
  it("resolves the default plan to every chosen line in bank order", () => {
    const resolved = resolvePlan(defaultPlan());

    expect(resolved.summary).toBe(defaultSummary);
    expect(resolved.roles.map(({ role }) => role.id)).toEqual(
      cvRoles.map((role) => role.id),
    );
    expect(resolved.roles.flatMap(({ lines }) => lines.length)).not.toEqual([]);
  });

  it("drops unknown and repeated ids and roles left with no line", () => {
    const resolved = resolvePlan({
      summary: "x",
      lineIds: ["sy-ui", "nope", "sy-ui", "iw-pwa"],
    });

    expect(resolved.roles.map(({ role }) => role.id)).toEqual([
      "iwonder",
      "syabas",
    ]);
    expect(
      resolved.roles.flatMap(({ lines }) => lines.map((l) => l.id)),
    ).toEqual(["iw-pwa", "sy-ui"]);
  });

  it("orders lines inside a role by the plan, and roles by the bank", () => {
    const resolved = resolvePlan({
      summary: "x",
      lineIds: ["sy-ui", "sa-awards", "sa-lead-team"],
    });

    expect(resolved.roles.map(({ role }) => role.id)).toEqual([
      "stashaway",
      "syabas",
    ]);
    expect(resolved.roles[0]?.lines.map((line) => line.id)).toEqual([
      "sa-awards",
      "sa-lead-team",
    ]);
  });

  it("keeps every default id in the bank and every bank id unique", () => {
    const ids = allLines.map((line) => line.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(
      resolvePlan(defaultPlan()).roles.flatMap((r) => r.lines).length,
    ).toBe(defaultPlan().lineIds.length);
  });
});

describe("CV bank text", () => {
  const texts = [
    defaultSummary,
    cvHeader.title,
    ...allLines.map((line) => line.text),
    ...cvRoles.flatMap((role) => [role.title, role.period]),
    ...cvSkills.flatMap((group) => [group.label, group.items]),
    ...cvEducation.flatMap((item) => [item.title, item.detail]),
  ];

  it("hits no confidential term, phone-like number or other email", () => {
    for (const text of texts) {
      expect(findBlockedReason(text), text).toBeNull();
    }
  });
});

describe("CV PDF", () => {
  async function inspect(buffer: Uint8Array) {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    return { pages: pdf.numPages, text };
  }

  it("fits two pages with every bank line chosen", async () => {
    const buffer = await renderToBuffer(
      CvDocument({
        summary: defaultSummary,
        lineIds: allLines.map((line) => line.id),
      }),
    );

    expect((await inspect(buffer)).pages).toBeLessThanOrEqual(2);
  });

  it("serves the default CV as a downloadable PDF with selectable text", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="Tong-Sheng-Ng-CV.pdf"',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    const { pages, text } = await inspect(
      new Uint8Array(await response.arrayBuffer()),
    );
    expect(pages).toBeLessThanOrEqual(2);
    expect(text).toContain("Tong Sheng Ng");
    expect(text).toContain("ngtongsheng@gmail.com");
    expect(findBlockedReason(text)).toBeNull();
  });
});
