export interface CompanyContext {
  company: string;
  role: string;
}

/** His headline. The welcome shows it in bold; it replaced the fixed title badge in the corner. */
export const HEADLINE =
  "Staff Engineer for Agentic Engineering, AI Automation & Internal Platforms";

const introduction = `I'm the AI guide to Tong Sheng, a ${HEADLINE}.`;

const publicWelcome = `Hi, ${introduction} Ask me anything about what he's built and how he works, or paste a job post and I'll tell you honestly how well he fits.`;

export function welcomeText(context?: CompanyContext): string {
  if (!context) return publicWelcome;
  return `Hi ${context.company} team, ${introduction} I already know about your ${context.role} role, so ask me how he fits, or anything else about him.`;
}
