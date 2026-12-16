import { randomInt } from "node:crypto";
import { z } from "zod";

// Shared by the server and the `company:add` script, so it stays free of server-only imports.
// The pattern is strict on purpose: only lowercase letters, digits and single hyphens ever reach a query.
const SLUG_MAX = 40;
const CODE_LENGTH = 4;
const CODE_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

const COMPANY_SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ROLE_SEGMENT = new RegExp(
  `^([a-z0-9]+(?:-[a-z0-9]+)*)-([a-z0-9]{${CODE_LENGTH}})$`,
);

export type CompanyLink = {
  companySlug: string;
  roleSlug: string;
  code: string;
};

/** The two route segments of `/{company}/{role}-{code}`, or null for anything that is not exactly that shape. */
export function parseCompanyLink(
  company: unknown,
  role: unknown,
): CompanyLink | null {
  if (typeof company !== "string" || typeof role !== "string") return null;
  if (company.length > SLUG_MAX || !COMPANY_SEGMENT.test(company)) return null;
  if (role.length > SLUG_MAX + 1 + CODE_LENGTH) return null;
  const [, roleSlug, code] = ROLE_SEGMENT.exec(role) ?? [];
  if (roleSlug === undefined || code === undefined) return null;
  if (roleSlug.length > SLUG_MAX) return null;
  return { companySlug: company, roleSlug, code };
}

export function companyLinkPath({
  companySlug,
  roleSlug,
  code,
}: CompanyLink): string {
  return `/${companySlug}/${roleSlug}-${code}`;
}

/** Four random lowercase letters and digits from the system random source. */
export function newLinkCode(): string {
  return Array.from(
    { length: CODE_LENGTH },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join("");
}

// Letters NFKD leaves whole because they are not accented forms of a base letter.
const PLAIN_LETTERS: Record<string, string> = {
  æ: "ae",
  ð: "d",
  đ: "d",
  ı: "i",
  ł: "l",
  ø: "o",
  œ: "oe",
  ß: "ss",
  þ: "th",
};

/** "Acme Pte. Ltd" becomes "acme-pte-ltd". Accents are dropped to their base letter. */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[æðđıłøœßþ]/g, (letter) => PLAIN_LETTERS[letter] ?? "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_MAX)
    .replace(/^-+|-+$/g, "");
}

export const JOB_DESCRIPTION_MAX = 12_000;
export const COMPANY_NOTES_MAX = 2_000;

const hasLetterOrDigit = (value: string) => slugify(value) !== "";
const NEEDS_LETTER = "needs at least one letter or digit";

// The JSON file the owner writes. Notes land in the model prompt, so they must be publishable (decision D19).
export const companyPageInput = z
  .strictObject({
    company: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .refine(hasLetterOrDigit, NEEDS_LETTER),
    role: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .refine(hasLetterOrDigit, NEEDS_LETTER),
    jobDescription: z.string().trim().min(1).max(JOB_DESCRIPTION_MAX),
    context: z.string().trim().max(COMPANY_NOTES_MAX),
    // Relative to the JSON file; the script reads and checks it.
    logoFile: z.string().trim().min(1).max(200).optional(),
  })
  .transform(({ company, role, jobDescription, context, logoFile }) => ({
    companyName: company,
    roleTitle: role,
    jobDescription,
    companyNotes: context,
    companySlug: slugify(company),
    roleSlug: slugify(role),
    logoFile,
  }));

export type CompanyPageInput = z.output<typeof companyPageInput>;
