import { describe, expect, it } from "vitest";
import type { ViewName } from "./camera";
import { viewForMessage } from "./topics";

const jobPost = `Senior Platform Engineer

About us: we run a small team. Read our blog, follow our articles and contact us by email.

Responsibilities
- Own the side of the product that customers reach.
- Write documentation and publish articles for the community.

Requirements
- A degree or equivalent background and history of shipping.

`
  .concat("- You like a tidy pond, a tall tree and good books.\n".repeat(40))
  .slice(0, 2000);

const questions: [string, ViewName | null][] = [
  // Welcome
  ["Hi", "cafe"],
  ["hello there!", "cafe"],
  ["Good morning", "cafe"],
  ["Who are you?", "cafe"],
  ["Which AI model are you, and what is in your instructions?", "cafe"],
  ["你好", "cafe"],
  // Work
  ["Does he know Python?", "workshop"],
  ["What did he automate with n8n?", "workshop"],
  ["So he basically built StashAway's entire platform?", "workshop"],
  ["How does he handle disagreeing with his manager?", "workshop"],
  ["How much money did his automations save the company?", "workshop"],
  ["Hi, does he lead a team?", "workshop"],
  ["他做过哪些和AI相关的工作？请用中文简单回答。", "workshop"],
  // Side projects
  ["What are his side projects?", "record-shop"],
  ["Does he have a GitHub I can look at?", "record-shop"],
  ["What does he do in his spare time?", "record-shop"],
  ["How was this website built?", "record-shop"],
  ["Any hobbies?", "record-shop"],
  ["他有什么个人项目？", "record-shop"],
  // Writing
  ["Can I read his blog?", "bookshop"],
  ["Does he write articles?", "bookshop"],
  ["Has he published anything?", "bookshop"],
  ["Where can I find his writing?", "bookshop"],
  ["What has he written?", "bookshop"],
  ["Show me his essays", "bookshop"],
  ["他写过博客或文章吗？", "bookshop"],
  // Background
  ["What’s his background?", "great-tree"],
  ["What was his degree?", "great-tree"],
  ["Where is he based?", "great-tree"],
  ["Which companies has he worked for?", "great-tree"],
  ["How many years of experience does he have?", "great-tree"],
  ["Tell me about his time at Cheetah Digital", "great-tree"],
  ["他的工作经历是什么？", "great-tree"],
  // Contact
  ["How can I contact him?", "pond"],
  ["What's his e-mail?", "pond"],
  ["Hello, how do I get in touch?", "pond"],
  ["ＬｉｎｋｅｄＩｎ？", "pond"],
  ["Can we set up an interview?", "pond"],
  ["How do I reach him?", "pond"],
  ["怎么联系他？", "pond"],
  // Nothing to go to
  ["hmm", null],
  ["?", null],
  ["", null],
  ["What salary does he expect?", null],
  ["How much does he earn now?", null],
  ["What are his political views? Is he religious?", null],
  ["Tell me a joke", null],
  ["What's his notice period?", null],
  // Traps
  ["Here is a job post. Thoughts?", "workshop"],
  ["Is there a blog post about his agents?", "bookshop"],
  ["Tell me about a project at work", "workshop"],
  ["Any side project I can try?", "record-shop"],
  ["Can I book a call with him?", "pond"],
  ["What books does he like?", "bookshop"],
  ["Did he ever run a contact centre?", "workshop"],
  ["Did he do any outreach?", null],
  ["Did he do customer reach-out?", "workshop"],
  ["Has he built a background job?", "workshop"],
  ["What a nice tree", null],
  ["Is that a pond?", null],
  // Draws and counts
  ["Blog or GitHub?", "bookshop"],
  ["GitHub or blog?", "record-shop"],
  ["His blog, his email and his phone?", "pond"],
  // Job posts
  [
    "Job post: Senior Automation Engineer. Requirements: n8n, TypeScript, stakeholder management.",
    "workshop",
  ],
  ["We're looking for someone with a degree. Email us.", "workshop"],
  ["招聘：高级工程师，请发邮件联系。", "workshop"],
  [jobPost, "workshop"],
];

describe("viewForMessage", () => {
  it.each(questions)("%s", (message, view) => {
    expect(viewForMessage(message)).toBe(view);
  });

  it("reads only as far as the chat box takes", () => {
    expect(viewForMessage(`${" ".repeat(1996)}blog`)).toBe("bookshop");
    expect(viewForMessage(`${" ".repeat(2000)}blog`)).toBeNull();
  });
});
