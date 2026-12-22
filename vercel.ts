import type { VercelConfig } from "@vercel/config/v1";

const findPatternsTopic = "find-patterns";

export const config: VercelConfig = {
  fluid: true,
  framework: "nextjs",
  functions: {
    "src/app/api/find-patterns/route.ts": {
      experimentalTriggers: [
        { topic: findPatternsTopic, type: "queue/v2beta" },
      ],
    },
  },
  schedules: {
    "find-patterns": {
      schedule: "*/30 * * * *",
      topic: findPatternsTopic,
    },
  },
};
