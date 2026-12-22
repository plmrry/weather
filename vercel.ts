import type { VercelConfig } from "@vercel/config/v1";

// Vercel reads this file before the build, so keep the values literal.
export const config: VercelConfig = {
  fluid: true,
  framework: "nextjs",
  functions: {
    "src/app/api/find-patterns/route.ts": {
      experimentalTriggers: [{ topic: "find-patterns", type: "queue/v2beta" }],
    },
  },
  schedules: {
    "find-patterns": {
      schedule: "*/30 * * * *",
      topic: "find-patterns",
    },
  },
};
