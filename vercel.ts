import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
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
      schedule: "0 0 */1 * *",
      timezone: "America/New_York",
      topic: "find-patterns",
    },
    "process-radials": {
      schedule: "0 0 */1 * *",
      timezone: "America/New_York",
      topic: "process-radials",
    },
  },
};
