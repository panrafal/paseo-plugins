import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { AllowancesSchema } from "./allowance";
import { SnapshotSchema } from "./schema";

export const listUsage = defineRpc({
  name: "session-usage.list",
  input: z.object({ refresh: z.boolean().default(false), revision: z.string().max(100).optional() }),
  output: SnapshotSchema,
});

/** Which daemon answers, so the app can match a plugin installation to a configured host. */
export const identifyHost = defineRpc({
  name: "session-usage.host",
  input: z.object({}),
  output: z.object({ serverId: z.string().nullable() }),
});

export const listAllowances = defineRpc({
  name: "session-usage.allowances",
  input: z.object({ refresh: z.boolean().default(false) }),
  output: AllowancesSchema,
});
