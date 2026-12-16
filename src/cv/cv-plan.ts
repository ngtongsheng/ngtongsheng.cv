import {
  type CvLine,
  type CvRole,
  cvRoles,
  defaultLineIds,
  defaultSummary,
} from "./cv-bank.ts";

export type CvPlan = { summary: string; lineIds: readonly string[] };

export type ResolvedCvRole = { role: CvRole; lines: readonly CvLine[] };

export type ResolvedCv = { summary: string; roles: readonly ResolvedCvRole[] };

export function defaultPlan(): CvPlan {
  return { summary: defaultSummary, lineIds: defaultLineIds };
}

/**
 * Roles always print in bank order (newest first) and a role with no chosen line is dropped. Within a role the
 * plan's order wins, so tailoring can lead with the most relevant line. Unknown and repeated ids are ignored.
 */
export function resolvePlan(plan: CvPlan): ResolvedCv {
  const seen = new Set<string>();
  const roles: ResolvedCvRole[] = [];
  for (const role of cvRoles) {
    const byId = new Map(role.lines.map((line) => [line.id, line]));
    const lines: CvLine[] = [];
    for (const id of plan.lineIds) {
      const line = byId.get(id);
      if (line === undefined || seen.has(id)) continue;
      seen.add(id);
      lines.push(line);
    }
    if (lines.length > 0) roles.push({ role, lines });
  }
  return { summary: plan.summary, roles };
}
