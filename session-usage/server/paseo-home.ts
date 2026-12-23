import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export function paseoHome(): string {
  const raw = process.env.PASEO_HOME ?? "~/.paseo";
  if (raw === "~") return homedir();
  return resolve(raw.startsWith("~/") ? join(homedir(), raw.slice(2)) : raw);
}

/** The daemon's own ID, resolved like Paseo does: the environment override, else `$PASEO_HOME/server-id`. */
export async function readServerId(home = paseoHome()): Promise<string | null> {
  const override = process.env.PASEO_SERVER_ID?.trim();
  if (override) return override;
  try { return (await readFile(join(home, "server-id"), "utf8")).trim() || null; }
  catch { return null; }
}
