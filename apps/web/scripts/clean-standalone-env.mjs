import { rm } from "node:fs/promises";
import { join } from "node:path";

// Next.js copies these files into standalone output; secrets belong at runtime.
for (const directory of [".next/standalone", ".next/standalone/apps/web"]) {
  for (const file of [".env", ".env.production"]) {
    await rm(join(directory, file), { force: true });
  }
}
