// Every line here is traceable to src/profile/profile.ts (decision D36). No new facts, no phone number.
// Lines stay short and action-first; numbers appear only where the profile states them.

export type CvLine = {
  /** Stable: tailoring picks lines by id, so renaming one breaks saved plans. */
  id: string;
  text: string;
  tags: readonly string[];
};

export type CvRole = {
  id: string;
  organisation: string;
  title: string;
  period: string;
  lines: readonly CvLine[];
};

export type CvSkillGroup = { label: string; items: string };

export const cvHeader = {
  name: "Tong Sheng Ng",
  title:
    "Staff Engineer, Agentic Engineering, AI Automation & Internal Platforms",
  location: "Malaysia",
} as const;

export const defaultSummary =
  "Staff Engineer for agentic engineering, AI automation and internal platforms, with about 17 years in software. I lead the internal automation team at StashAway, a regulated fintech, and enable non-engineers to build with guardrails. I want a role that owns automation and internal platforms end to end, close to the business.";

export const cvRoles: readonly CvRole[] = [
  {
    id: "stashaway",
    organisation: "StashAway",
    title:
      "Staff Engineer, Agentic Engineering, AI Automation & Internal Platforms, lead of the internal automation team",
    period: "Mar 2022 to present",
    lines: [
      {
        id: "sa-lead-team",
        text: "Lead the internal automation team of four to six non-engineers and develop them toward engineer-level capability.",
        tags: ["leadership", "enablement", "automation"],
      },
      {
        id: "sa-n8n-skill",
        text: "Wrote or co-wrote the company's official n8n skill, giving operations, support and compliance colleagues a guard-railed way to build automations.",
        tags: ["enablement", "automation", "agents"],
      },
      {
        id: "sa-mentor",
        text: "Mentored seven or more colleagues from non-technical functions. Four colleagues I trained each received Employee of the Year 2025.",
        tags: ["leadership", "enablement", "mentoring"],
      },
      {
        id: "sa-scale",
        text: "Developer on more than 90 completed automation and tooling projects. Own about 200 workflows in the customer-support automation workspace.",
        tags: ["automation", "delivery"],
      },
      {
        id: "sa-hours",
        text: "Three shipped automations handle about 660 cases a week and save an estimated 110 hours of manual work a week.",
        tags: ["automation", "operations", "results"],
      },
      {
        id: "sa-support-ai",
        text: "Led the design and rollout of AI-assisted customer support, starting in a shadow phase where the agent proposes and people review.",
        tags: ["agents", "operations", "support"],
      },
      {
        id: "sa-support-agent",
        text: "Designed and built a customer-facing, tool-calling AI agent for account-closure tickets, with shadow mode before go-live and human approval of the irreversible action.",
        tags: ["agents", "operations", "support"],
      },
      {
        id: "sa-faq-search",
        text: "Built hybrid FAQ search as an agent tool: BM25 plus embeddings, combined with reciprocal-rank fusion.",
        tags: ["agents", "data", "engineering"],
      },
      {
        id: "sa-model-evals",
        text: "Designed and ran model evaluation and a canary model swap with rollback for ticket classification. A replay eval preceded a support-agent model swap.",
        tags: ["agents", "reliability", "engineering"],
      },
      {
        id: "sa-llm-spend",
        text: "Designed and built LLM spend attribution: each LLM request carries its workflow identity, and a daily Slack report adds up spend per workflow.",
        tags: ["agents", "platform", "engineering"],
      },
      {
        id: "sa-pii-guardrails",
        text: "Designed and built personal-data guardrails for LLM prompts and AI coding agents with open-source Presidio, including redacted reads of tickets and workflow runs.",
        tags: ["agents", "compliance", "platform"],
      },
      {
        id: "sa-agentic",
        text: "Designed an agent-driven engineering process: plan, task graph, fresh-context workers, review, human gates and proof before done.",
        tags: ["agents", "process", "engineering"],
      },
      {
        id: "sa-tooling",
        text: "Contribute to the company's internal command-line tool and access gateway, including native Windows support and installs that need no source-control account.",
        tags: ["tooling", "enablement", "agents"],
      },
      {
        id: "sa-admin-access",
        text: "Built a skill and a read-only code access path for admin platform changes that go through normal merge-request review.",
        tags: ["enablement", "agents", "tooling"],
      },
      {
        id: "sa-ops-advisor",
        text: "Redesign legacy workflows end to end for operations, customer support, compliance and marketing, starting from the operating model.",
        tags: ["operations", "process", "compliance"],
      },
      {
        id: "sa-dashboards",
        text: "Built internal dashboards for advisory, compliance and operations teams covering screening, review queues and reporting.",
        tags: ["compliance", "operations", "fullstack"],
      },
      {
        id: "sa-reconciliation",
        text: "Automated parsing and matching of bank and payment files, with exception queues for people to resolve.",
        tags: ["operations", "finance", "automation"],
      },
      {
        id: "sa-doc-checks",
        text: "Built AI-assisted checks for uploaded documents that shortened turnaround and reduced errors in the onboarding review queue.",
        tags: ["agents", "compliance", "operations"],
      },
      {
        id: "sa-platform",
        text: "Own the shared automation platform (n8n) and worked on its major version upgrade. Set up error workflows so failed automations notify a named owner.",
        tags: ["platform", "automation", "reliability"],
      },
      {
        id: "sa-web-chapter",
        text: "Remain the key person for the web engineering chapter. Managed three web engineers and set their technical direction.",
        tags: ["leadership", "web", "engineering"],
      },
      {
        id: "sa-web",
        text: "Led the move of a legacy React app to Next.js and of the content layer from Contentful to Strapi. Delivered two company websites.",
        tags: ["web", "fullstack", "engineering"],
      },
      {
        id: "sa-teaching",
        text: "Teach through an n8n crash course, AI sharing sessions, live coding, brown-bag talks and design-thinking workshops.",
        tags: ["enablement", "mentoring", "teaching"],
      },
      {
        id: "sa-awards",
        text: "Employee of the Year 2023 for simplifying fragmented legacy processes, and 2024 for ownership and results across web, data, AI and automation.",
        tags: ["recognition"],
      },
    ],
  },
  {
    id: "interactive-resume",
    organisation: "Personal project",
    title: "Interactive resume with GenAI chat and tailored CV",
    period: "Live",
    lines: [
      {
        id: "ir-chat",
        text: "Run a GenAI chat in production with real visitors, told to answer only from one fixed profile, with an output check, per-visitor limits and a daily cost cap.",
        tags: ["agents", "fullstack", "engineering"],
      },
      {
        id: "ir-tailored-cv",
        text: "Built a tailored CV: the model picks and orders lines from a bank, printed word for word; its only free text is a short summary, which code does not fact-check.",
        tags: ["agents", "fullstack", "engineering"],
      },
    ],
  },
  {
    id: "iwonder",
    organisation: "iWonder",
    title: "Web and TV Platform Lead Engineer (part-time)",
    period: "Jan 2021 to Sep 2024",
    lines: [
      {
        id: "iw-pwa",
        text: "Rebuilt a single-page web app as a serverless Next.js progressive web app in about two months.",
        tags: ["web", "fullstack", "engineering"],
      },
      {
        id: "iw-lighthouse",
        text: "Raised mobile Lighthouse scores from under 30 to above 85.",
        tags: ["web", "performance", "results"],
      },
      {
        id: "iw-tv",
        text: "Built a Samsung Tizen TV app and a custom video player. Led outsourced engineers.",
        tags: ["web", "leadership", "engineering"],
      },
    ],
  },
  {
    id: "driveflux",
    organisation: "Driveflux",
    title: "Full-stack Engineer (part-time)",
    period: "Jan 2021 to Apr 2021",
    lines: [
      {
        id: "df-scraper",
        text: "Built a web scraper and an admin app for pricing analysis with Next.js, MongoDB and Puppeteer.",
        tags: ["fullstack", "data", "engineering"],
      },
    ],
  },
  {
    id: "cheetah",
    organisation: "Cheetah Digital",
    title: "Principal Engineer",
    period: "Jan 2019 to Mar 2022",
    lines: [
      {
        id: "cd-coaching",
        text: "Coached front-end engineers across three agile teams.",
        tags: ["leadership", "mentoring", "web"],
      },
      {
        id: "cd-architecture",
        text: "Designed repository structures, microservices and design systems.",
        tags: ["architecture", "web", "engineering"],
      },
      {
        id: "cd-modules",
        text: "Owned shared modules: UI library, authentication, advanced search and global navigation.",
        tags: ["web", "engineering", "platform"],
      },
    ],
  },
  {
    id: "randstad",
    organisation: "Randstad",
    title: "Senior Front-end Developer and UX Lead",
    period: "Jan 2016 to Jan 2019",
    lines: [
      {
        id: "rs-portals",
        text: "Code owner for the client and candidate portals.",
        tags: ["web", "engineering"],
      },
      {
        id: "rs-ux",
        text: "Led UX research and design sprints.",
        tags: ["ux", "leadership"],
      },
    ],
  },
  {
    id: "bojio",
    organisation: "Bojio Me Service",
    title: "Founder",
    period: "2015 to 2016",
    lines: [
      {
        id: "bj-founder",
        text: "Founded a business delivering UX, web and branding for clients.",
        tags: ["ux", "web", "founder"],
      },
    ],
  },
  {
    id: "xerox",
    organisation: "Xerox Services",
    title: "System Development Specialist",
    period: "2012 to 2015",
    lines: [
      {
        id: "xs-microsites",
        text: "Built microsites and client prototypes.",
        tags: ["web", "engineering"],
      },
    ],
  },
  {
    id: "syabas",
    organisation: "Syabas Technology",
    title: "User Interface Engineer",
    period: "2009 to 2012",
    lines: [
      {
        id: "sy-ui",
        text: "Built user interfaces and apps for set-top media products.",
        tags: ["web", "engineering"],
      },
    ],
  },
];

export const cvSkills: readonly CvSkillGroup[] = [
  {
    label: "Languages and front end",
    items: "TypeScript, JavaScript, React, Next.js, HTML and CSS, Python, SQL",
  },
  {
    label: "AI and enablement",
    items:
      "AI coding agents, agent workflow design, agent skills and rules, enabling non-engineers, model and cost control",
  },
  {
    label: "Back end and data",
    items:
      "Node services, REST and GraphQL, PostgreSQL, MongoDB, Redis, Kafka, Temporal",
  },
  {
    label: "Automation",
    items:
      "n8n, Zendesk, Slack, WhatsApp Business, Excel and Google Sheets scripting",
  },
  {
    label: "Cloud",
    items: "AWS, GCP, Vercel, Docker, Kubernetes, GitLab CI",
  },
];

export const cvEducation: readonly { title: string; detail: string }[] = [
  {
    title: "BSc in Technology Multimedia",
    detail: "Universiti Malaysia Sabah, 2009",
  },
  { title: "Adobe Certified Expert, Adobe Flash CS3", detail: "2009" },
];

export const defaultLineIds: readonly string[] = [
  "sa-lead-team",
  "sa-n8n-skill",
  "sa-mentor",
  "sa-scale",
  "sa-hours",
  "sa-support-agent",
  "sa-agentic",
  "sa-tooling",
  "sa-admin-access",
  "sa-ops-advisor",
  "sa-dashboards",
  "sa-reconciliation",
  "sa-doc-checks",
  "sa-platform",
  "sa-web-chapter",
  "sa-web",
  "sa-teaching",
  "sa-awards",
  "ir-chat",
  "iw-pwa",
  "iw-lighthouse",
  "iw-tv",
  "df-scraper",
  "cd-coaching",
  "cd-architecture",
  "cd-modules",
  "rs-portals",
  "rs-ux",
  "bj-founder",
  "xs-microsites",
  "sy-ui",
];
