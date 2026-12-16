import "server-only";

/**
 * Terms an answer must never contain. Matched case-insensitively as whole words.
 *
 * The profile's privacy section rules out vendor names, internal hostnames and credentials. Vendor names are not
 * listed here: this file is source code, and listing them would name them. The seed holds only markers that name
 * nothing: credential headers and internal-hostname suffixes. The repo is public, so never add a real name here.
 */
export const confidentialTerms: readonly string[] = [
  "PRIVATE KEY-----",
  "aws_secret_access_key",
  ".svc.cluster.local",
  ".internal",
  ".corp",
];
