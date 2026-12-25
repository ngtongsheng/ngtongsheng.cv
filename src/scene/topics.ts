import type { ViewName } from "./camera";

/** The chat box takes no more than this. */
const READ = 2000;
const WORD = 2;
const PHRASE = 3;
/** A Chinese entry this long counts as a phrase. */
const HAN_PHRASE = 4;
/** From this length on, two headings of a job post are enough to tell one. */
const PASTED = 300;

/** What visitors ask about at each place, comma-separated. "tree" and "pond" are scenery, not topics. */
const TOPICS: Partial<Record<ViewName, string>> = {
  // Loses against every other place: "hi, what is his email" is about contact.
  cafe: `hi, hello, hey, hiya, welcome, good morning, good afternoon, good evening,
    who are you, what are you, are you a bot, are you human, ai model are you,
    who is he, who is tong sheng, 你好, 您好, 嗨, 你是谁`,
  workshop: `work, works, working, worked, job, jobs, role, roles, at work, project,
    projects, project at work, projects at work, skill, skills, stack, tech stack,
    experience with, experience in, hire, hiring, candidate, fit, stashaway, fintech,
    n8n, zendesk, presidio, litellm, typescript, javascript, react, next js, nextjs,
    python, sql, golang, scala, kotlin, angular, deno, figma, storybook, playwright,
    contentful, strapi, claude code, ai, llm, llms, rag, agent, agents, agentic,
    automation, automations, automate, automated, workflow, workflows, platform,
    platforms, tooling, internal tools, access gateway, guardrails, redaction,
    chatbot, engineer, engineers, engineering, team, teams, lead, leads, leadership,
    manage, manages, managed, manager, mentor, mentored, mentoring, teach, teaches,
    teaching, workshop, workshops, compliance, aml, operations, customer support,
    customer reach out, contact centre, contact center, background job,
    background jobs, achievements, outcomes, recognition, employee of the year,
    工作, 项目, 技能, 自动化, 智能体, 团队, 技术, 公司`,
  "record-shop": `side project, side projects, personal project, personal projects,
    own projects, hobby, hobbies, own time, spare time, free time, outside work,
    outside of work, weekend, weekends, github, open source, this site,
    this website, interactive resume, personal assistant, what is friday, comfyui,
    stable diffusion, suno, 个人项目, 业余项目, 业余, 副业, 爱好, 开源`,
  bookshop: `blog, blogs, blog post, blog posts, article, articles, writing,
    writings, writes, essay, essays, books, publish, published, does he write,
    has he written, 博客, 文章, 写作`,
  "great-tree": `background, career, history, timeline, experience,
    years of experience, how many years, how long has he, education, degree,
    university, universiti, studied, study, graduate, graduated, school,
    where is he from, where is he based, based in, previous roles, previous jobs,
    previous companies, past roles, past jobs, earlier roles, worked before,
    which companies, what companies, randstad, cheetah, cheetah digital, xerox,
    syabas, bojio, iwonder, driveflux, adobe certified, community, google cloud,
    meetup, meetups, conference, conferences, public speaking, talks, volunteer,
    volunteering, 背景, 经历, 工作经历, 学历, 大学, 毕业, 教育, 几年`,
  pond: `contact, email, emails, e mail, linkedin, phone, interview, reach,
    reach out, in touch, get in touch, get hold of, book a call, book a meeting,
    book a chat, book some time, schedule a call, set up a call, arrange a call,
    have a call, jump on a call, a call with, talk to him, talk with him,
    speak to him, speak with him, chat with him, message him, meet him,
    联系, 联络, 邮箱, 邮件, 电话`,
};

/** Any one of these makes the message a job post, however short it is. */
const JOB_POST = [
  "job post",
  "job posts",
  "job posting",
  "job description",
  "job ad",
  "job advert",
  "job opening",
  "we are hiring",
  "we're hiring",
  "we are looking for",
  "we're looking for",
];
const JOB_POST_HAN = ["招聘", "职位描述", "岗位职责", "任职要求"];
const JOB_HEADINGS = [
  "responsibilities",
  "requirements",
  "qualifications",
  "about the role",
  "about us",
  "the role",
  "what you'll do",
  "you will",
  "you'll",
  "nice to have",
  "benefits",
  "years of experience",
  "candidate",
  "apply",
];

const HAN = /\p{Script=Han}/u;
const LATIN_WORD = /[\p{Script=Latin}\p{N}]+(?:'[\p{Script=Latin}\p{N}]+)*/gu;

const entries = Object.entries(TOPICS).flatMap(([view, list]) =>
  list.split(",").map((entry) => [entry.trim(), view as ViewName] as const),
);
const latin = new Map(entries.filter(([entry]) => !HAN.test(entry)));
const longest = Math.max(
  ...[...latin.keys()].map((entry) => entry.split(" ").length),
);
/** Longest first, so that a compound is not also counted by its parts. */
const han = entries
  .filter(([entry]) => HAN.test(entry))
  .sort(([a], [b]) => b.length - a.length);

interface Match {
  view: ViewName;
  at: number;
  weight: number;
}

function latinMatches(words: RegExpExecArray[]): Match[] {
  const matches: Match[] = [];
  let from = 0;
  while (from < words.length) {
    let count = Math.min(longest, words.length - from);
    for (; count > 0; count--) {
      const run = words.slice(from, from + count);
      const view = latin.get(run.map(([word]) => word).join(" "));
      if (!view) continue;
      const weight = count > 1 ? PHRASE : WORD;
      matches.push({ view, at: run[0]?.index ?? 0, weight });
      break;
    }
    from += Math.max(count, 1);
  }
  return matches;
}

function hanMatches(text: string): Match[] {
  const matches: Match[] = [];
  let rest = text;
  for (const [entry, view] of han) {
    const weight = entry.length >= HAN_PHRASE ? PHRASE : WORD;
    const blank = " ".repeat(entry.length);
    for (let at = rest.indexOf(entry); at >= 0; at = rest.indexOf(entry)) {
      matches.push({ view, at, weight });
      rest = rest.slice(0, at) + blank + rest.slice(at + entry.length);
    }
  }
  return matches;
}

function isJobPost(text: string, words: RegExpExecArray[]): boolean {
  const spaced = ` ${words.map(([word]) => word).join(" ")} `;
  const holds = (phrase: string) => spaced.includes(` ${phrase} `);
  return (
    JOB_POST.some(holds) ||
    JOB_POST_HAN.some((entry) => text.includes(entry)) ||
    (text.length >= PASTED && JOB_HEADINGS.filter(holds).length >= 2)
  );
}

/**
 * The place a visitor's message is about, or null when it names none. It runs in the browser and keeps nothing.
 * The most matches win and a phrase counts for more than a word; on a draw, the place named first.
 */
export function viewForMessage(message: string): ViewName | null {
  const text = message
    .slice(0, READ)
    .replace(/[‘’ʼ′`´]/g, "'")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/'s(?![a-z])/g, " is");
  const words = [...text.matchAll(LATIN_WORD)];
  if (isJobPost(text, words)) return "workshop";

  const scores = new Map<ViewName, { score: number; first: number }>();
  for (const { view, at, weight } of [
    ...latinMatches(words),
    ...hanMatches(text),
  ]) {
    const { score, first } = scores.get(view) ?? { score: 0, first: at };
    scores.set(view, { score: score + weight, first: Math.min(first, at) });
  }
  const [best] = [...scores]
    .filter(([view]) => view !== "cafe")
    .sort(([, a], [, b]) => b.score - a.score || a.first - b.first);
  return best?.[0] ?? (scores.has("cafe") ? "cafe" : null);
}
