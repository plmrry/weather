import type { ScheduleQueueMessage } from "@vercel/schedules";
import { handleCallback } from "@vercel/queue";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { radialsWorkflow } from "#/app/(v2)/v2/stations/[stationCode]/radials/[...fileKey]/workflow";
import { listScans } from "#/nexrad/archive";

/** Oklahoma City, in the middle of Tornado Alley. */
const dailyStation = "KTLX";

/**
 * Consumes the topic that the schedule in `vercel.ts` publishes to. This is the
 * only place that starts the radials workflow, because every run costs money.
 */
export const POST = handleCallback<ScheduleQueueMessage>(async (message) => {
  const [scan] = await listScans(dailyStation, {
    count: 1,
    signal: AbortSignal.timeout(30_000),
    until: Date.now(),
  });
  if (!scan) {
    console.warn(`[process-radials] ${dailyStation} has no recent scan`);
    return;
  }

  try {
    await start(radialsWorkflow, [{ fileKey: scan.key }], {
      hook: {
        minRetention: "7 days",
        token: `process-radials:${message.executionId}`,
      },
    });
  } catch (error) {
    // The queue can deliver twice; the first delivery already started the run.
    if (HookConflictError.is(error)) return;
    throw error;
  }
});
