/**
 * Zod tries `new Function` when the first schema is made. The site's Content-Security-Policy refuses that, and the
 * browser reports it on every visit. Import this before anything that makes a schema.
 */
import { config } from "zod";

config({ jitless: true });
