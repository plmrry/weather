import type { ScheduleQueueMessage } from "@vercel/schedules";
import { handleCallback } from "@vercel/queue";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { findPatternsWorkflow } from "#/workflows/find-patterns";

/**
 * Consumes the topic that the schedule in `vercel.ts` publishes to. The queue
 * trigger there makes this route private and retries it if starting fails.
 */
export const POST = handleCallback<ScheduleQueueMessage>(async (message) => {
  try {
    await start(findPatternsWorkflow, [message.scheduledAt], {
      hook: {
        minRetention: "7 days",
        token: `find-patterns:${message.executionId}`,
      },
    });
  } catch (error) {
    // The queue can deliver twice; the first delivery already started the run.
    if (HookConflictError.is(error)) return;
    throw error;
  }
});
