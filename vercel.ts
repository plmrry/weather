import type { VercelConfig } from "@vercel/config/v1";

// Vercel reads this file before the build, so keep the values literal.
export const config: VercelConfig = {
  fluid: true,
  framework: "nextjs",
  functions: {
    "src/app/api/find-patterns/route.ts": {
      experimentalTriggers: [{ topic: "find-patterns", type: "queue/v2beta" }],
    },
    "src/app/api/process-radials/route.ts": {
      experimentalTriggers: [
        { topic: "process-radials", type: "queue/v2beta" },
      ],
    },
  },
  schedules: {
    "find-patterns": {
      // Storms in the US tend to peak in the late afternoon and evening.
      schedule: "0 17 * * *",
      timezone: "America/New_York",
      topic: "find-patterns",
    },
    "process-radials": {
      schedule: "0 17 * * *",
      timezone: "America/New_York",
      topic: "process-radials",
    },
  },
};
