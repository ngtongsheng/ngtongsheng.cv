import { describe, expect, it } from "vitest";
import { welcomeText } from "./welcome";

describe("welcomeText", () => {
  it("greets public visitors and invites a job post", () => {
    expect(welcomeText()).toBe(
      "Hi, I'm the AI guide to Tong Sheng, a Staff Engineer for Agentic Engineering, AI Automation & Internal Platforms. Ask me anything about what he's built and how he works, or paste a job post and I'll tell you honestly how well he fits.",
    );
  });

  it("names the company and role on a company link", () => {
    const text = welcomeText({ company: "Acme", role: "Staff Engineer" });
    expect(text).toBe(
      "Hi Acme team, I'm the AI guide to Tong Sheng, a Staff Engineer for Agentic Engineering, AI Automation & Internal Platforms. I already know about your Staff Engineer role, so ask me how he fits, or anything else about him.",
    );
    expect(text).not.toMatch(/job post/i);
  });
});
