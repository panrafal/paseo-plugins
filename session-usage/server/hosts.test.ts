import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { hostConnections, registerHostConnection, subscribeHostConnections, type HostConnection } from "../client/host-registry";
import { isSlotSelected, toggleAllowanceSlot, type Allowances } from "../shared/allowance";
import { allowanceCards, mergeHostSessions } from "../shared/hosts";
import { EMPTY_FILTERS, filterSessions, sortRows, toCsv } from "../shared/model";
import { estimateCost, PRICING_DATE } from "../shared/pricing";
import { emptyMetrics, type Session } from "../shared/schema";
import { groupSessionRows } from "../shared/table";
import { fixture } from "./model.test";
import { readServerId } from "./paseo-home";

const session = (id: string, changes: Partial<Session> = {}): Session => ({ ...fixture(id), ...changes });
const host = (id: string, sessions: Session[], allowances?: Allowances) => ({ id, label: id.toUpperCase(), sessions, allowances });

test("one host's sessions pass through untouched", () => {
  const sessions = [session("a")];
  assert.equal(mergeHostSessions([host("one", sessions)]), sessions);
  assert.deepEqual(mergeHostSessions([]), []);
});
test("hosts merge with copies counted once, distinct IDs and shared Git projects", () => {
  const remote = "remote:github.com/acme/app";
  const merged = mergeHostSessions([
    host("one", [session("copy", { bytes: 100 }), session("word-pair"), session("a", { projectId: "p1", projectKey: remote })]),
    host("two", [session("copy", { bytes: 900 }), session("word-pair", { startedAt: "2026-09-09T00:00:00Z" }), session("b", { projectId: "p2", projectKey: remote }), session("local", { projectId: "p3", projectKey: null })]),
  ]);
  assert.deepEqual(merged.map((s) => [s.id, s.hostId]), [["word-pair", "one"], ["a", "one"], ["copy", "two"], ["two/word-pair", "two"], ["b", "two"], ["local", "two"]]);
  const rows = filterSessions(merged, EMPTY_FILTERS);
  assert.deepEqual(groupSessionRows(rows, "host").map((g) => [g.label, g.rows.length]), [["ONE", 2], ["TWO", 4]]);
  assert.equal(groupSessionRows(rows, "project").find((g) => g.id.includes(remote))?.rows.length, 2);
  assert.deepEqual(filterSessions(merged, { ...EMPTY_FILTERS, hosts: ["one"] }).map((r) => r.session.id), ["word-pair", "a"]);
  assert.equal(sortRows(rows, "host", "desc")[0].session.hostId, "two");
  assert.match(toCsv(rows), /"Host"[\s\S]*"TWO"/);
});
test("equal copies prefer the host whose Paseo agent owns the session", () => {
  const merged = mergeHostSessions([host("one", [session("copy", { agentId: null })]), host("two", [session("copy")])]);
  assert.deepEqual(merged.map((s) => s.hostId), ["two"]);
});

const limits = (fetchedAt: string, resetsAt: string, usedPct: number): Allowances => ({ fetchedAt, error: null, providers: [{ providerId: "claude", displayName: "Claude", status: "available", windows: [{ id: "weekly", label: "Weekly", resetsAt, usedPct }] }] });
test("hosts on one account share an allowance card with the latest reading", () => {
  const cards = allowanceCards([
    host("one", [session("a")], limits("2026-09-17T12:00:00Z", "2026-09-20T11:00:00Z", 40)),
    host("two", [session("b")], limits("2026-09-17T12:04:00Z", "2026-09-20T11:00:01Z", 41)),
    host("three", [session("c")], limits("2026-09-17T12:04:00Z", "2026-09-22T08:00:00Z", 41)),
    host("four", [session("d", { provider: "codex" })], limits("2026-09-17T12:04:00Z", "2026-09-20T11:00:00Z", 41)),
  ]);
  assert.deepEqual(cards.map((card) => [card.hostIds, card.provider.windows[0].usedPct]), [[["one", "two"], 41], [["three"], 41]]);
  const idle = limits("2026-09-17T12:00:00Z", "2026-09-20T11:00:00Z", 0);
  assert.equal(allowanceCards([host("one", [session("a")], idle), host("two", [session("b")], idle)]).length, 2);
});
test("allowance slots select and clear their hosts", () => {
  const slot = { key: "2026-09-17", start: 0, future: false, inputTokens: 0, uncachedTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, estimatedCostUsd: 0, measured: 0 };
  const chosen = toggleAllowanceSlot(EMPTY_FILTERS, "claude", slot, [], ["one"]);
  assert.deepEqual(chosen.hosts, ["one"]);
  assert.equal(isSlotSelected(chosen, "claude", slot, [], ["one"]), true);
  assert.equal(isSlotSelected(chosen, "claude", slot, []), false);
});

test("current models are priced, with Haiku 5.5's step per request", () => {
  const usage = (uncachedTokens: number, cacheReadTokens = 0) => ({ ...emptyMetrics(), uncachedTokens, cacheReadTokens, cacheWriteTokens: 0, outputTokens: 1_000 });
  const close = (model: string, metrics: ReturnType<typeof usage>, expected: number) => assert.ok(Math.abs(estimateCost(model, metrics)! - expected) < 1e-12, model);
  for (const model of ["claude-fable-5-2", "claude-opus-5-6", "claude-sonnet-5-5", "claude-sonnet-5-6", "gpt-6.1-sol", "gpt-6.2-sol", "gpt-6.2-astra", "gpt-6.3-astra"]) assert.notEqual(estimateCost(model, usage(1)), null, model);
  close("claude-fable-5-2", usage(1_000, 10_000), (1_000 * 8 + 10_000 * 0.2 + 1_000 * 40) / 1e6);
  close("claude-haiku-5-5", usage(1_000, 99_000), (1_000 * 0.1 + 99_000 * 0.01 + 1_000 * 0.5) / 1e6);
  close("claude-haiku-5-5", usage(1_001, 99_000), (1_001 * 0.5 + 99_000 * 0.05 + 1_000 * 2.5) / 1e6);
  assert.equal(estimateCost("codex-auto-review", usage(1)), null);
  assert.match(PRICING_DATE, /^\d{4}-\d{2}-\d{2}$/);
});

test("installations register and leave the shared host list", () => {
  let changes = 0;
  const stop = subscribeHostConnections(() => { changes++; });
  const rpc = (async () => ({})) as unknown as HostConnection["rpc"];
  const [first, second] = [registerHostConnection(rpc), registerHostConnection(rpc)];
  assert.equal(new Set(hostConnections().map((connection) => connection.id)).size, 2);
  first(); first(); second(); stop();
  assert.equal(hostConnections().length, 0);
  assert.ok(changes >= 4);
});
test("the daemon ID comes from the Paseo home", async () => {
  const home = await mkdtemp(join(tmpdir(), "session-usage-home-"));
  try {
    assert.equal(await readServerId(home), null);
    await writeFile(join(home, "server-id"), "srv_test\n");
    assert.equal(await readServerId(home), "srv_test");
  } finally { await rm(home, { recursive: true, force: true }); }
});
