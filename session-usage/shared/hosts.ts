import { allowanceProviders, usedPercent, type Allowances, type ProviderAllowance } from "./allowance";
import type { Session } from "./schema";

export interface HostUsage { id: string; label: string; sessions: Session[]; allowances: Allowances | undefined }

const copyKey = (session: Session) => JSON.stringify([session.nativeId, session.startedAt]);

/**
 * One session list for every host. A transcript copied between hosts counts once, from its fullest
 * copy, and projects with the same Git remote become one project. A single host passes through.
 */
export function mergeHostSessions(hosts: Pick<HostUsage, "id" | "label" | "sessions">[]): Session[] {
  if (hosts.length < 2) return hosts[0]?.sessions ?? [];
  const fullest = new Map<string, { hostId: string; bytes: number; linked: boolean }>();
  for (const host of hosts) for (const session of host.sessions) {
    const key = copyKey(session), best = fullest.get(key), linked = session.agentId !== null;
    if (!best || session.bytes > best.bytes || (session.bytes === best.bytes && linked && !best.linked)) fullest.set(key, { hostId: host.id, bytes: session.bytes, linked });
  }
  const ids = new Set<string>();
  const merged: Session[] = [];
  for (const host of hosts) for (const session of host.sessions) {
    if (fullest.get(copyKey(session))!.hostId !== host.id) continue;
    // Some providers name sessions with words, so two hosts can use one ID for different sessions.
    const id = ids.has(session.id) ? `${host.id}/${session.id}` : session.id;
    ids.add(id);
    merged.push({ ...session, id, hostId: host.id, hostLabel: host.label, projectId: session.projectKey ?? session.projectId });
  }
  return merged;
}

export interface AllowanceCard {
  key: string;
  provider: ProviderAllowance;
  hostIds: string[];
  hostLabels: string[];
  fetchedAt: string | null;
}
const RESET_TOLERANCE_MS = 2 * 60_000;
/**
 * Paseo does not name the account behind an allowance. Windows start with the account's first use,
 * so the same reset times mean the same account. Unused windows are skipped: their reset time can
 * simply follow the clock.
 */
function sameAccount(a: ProviderAllowance, b: ProviderAllowance): boolean {
  if (a.providerId !== b.providerId) return false;
  let matches = 0;
  for (const window of a.windows) {
    const other = b.windows.find((candidate) => candidate.id === window.id);
    if (!other || !usedPercent(window) || !usedPercent(other)) continue;
    const gap = Math.abs(Date.parse(window.resetsAt ?? "") - Date.parse(other.resetsAt ?? ""));
    if (!Number.isFinite(gap)) continue;
    if (gap > RESET_TOLERANCE_MS) return false;
    matches++;
  }
  return matches > 0;
}
/** One card per provider account: hosts signed in to the same account share it, with the latest reading. */
export function allowanceCards(hosts: HostUsage[]): AllowanceCard[] {
  const cards: AllowanceCard[] = [];
  for (const host of hosts) for (const provider of allowanceProviders(host.allowances, host.sessions)) {
    const fetchedAt = host.allowances?.fetchedAt ?? null;
    const card = cards.find((candidate) => !candidate.hostIds.includes(host.id) && sameAccount(candidate.provider, provider));
    if (!card) { cards.push({ key: `${host.id}:${provider.providerId}`, provider, hostIds: [host.id], hostLabels: [host.label], fetchedAt }); continue; }
    card.hostIds.push(host.id);
    card.hostLabels.push(host.label);
    if (Date.parse(fetchedAt ?? "") > Date.parse(card.fetchedAt ?? "")) { card.provider = provider; card.fetchedAt = fetchedAt; }
  }
  return cards;
}
