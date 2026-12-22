import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { version } from '@playwright/test/package.json';
import playwrightConfig from '../../playwright.config.ts';

// Fitness tests for docs/specs/process/CI--time-budget.feature (CI-001..005).
type Entry = { name: string; args: string };
type Job = { needs?: string | string[]; container?: { image?: string }; 'timeout-minutes'?: number; if?: string; strategy?: { matrix?: { include?: Entry[] } } };
type Workflow = { env?: Record<string, unknown>; jobs: Record<string, Job> };

const workflow = parse(readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8')) as Workflow;
const { jobs } = workflow;
const LIMIT_MINUTES = 5;

const needsOf = (job: Job): string[] => (job.needs === undefined ? [] : ([] as string[]).concat(job.needs));
// Sum of timeouts along the longest needs chain ending at `id`; NaN when a timeout is missing, so it fails.
const chainMinutes = (all: Record<string, Job>, id: string): number =>
  (all[id]['timeout-minutes'] ?? NaN) + Math.max(0, ...needsOf(all[id]).map(dep => chainMinutes(all, dep)));

// Matrix entries and their playwright projects, shard defaulting to 1/1.
function parseArgs(args: string): { projects: string[]; shard: [number, number] } {
  const shard = /--shard=(\d+)\/(\d+)/.exec(args);
  return {
    projects: [...args.matchAll(/--project=(\S+)/g)].map(m => m[1]),
    shard: shard ? [Number(shard[1]), Number(shard[2])] : [1, 1],
  };
}
// A project is covered by one 1/1 group, or by shards 1..n of one n with no gap and no repeat.
function isComplete(shards: [number, number][]): boolean {
  const total = shards[0]?.[1];
  if (total === undefined || shards.some(([, n]) => n !== total)) return false;
  const indexes = shards.map(([i]) => i).sort((a, b) => a - b);
  return indexes.length === total && indexes.every((i, k) => i === k + 1);
}
function coverage(entries: Entry[], known: string[]) {
  const shardsOf = new Map<string, [number, number][]>();
  const unknown: string[] = [];
  for (const entry of entries) {
    const { projects, shard } = parseArgs(entry.args);
    for (const name of projects) {
      if (!known.includes(name)) unknown.push(name);
      shardsOf.set(name, [...(shardsOf.get(name) ?? []), shard]);
    }
  }
  const incomplete = known.filter(name => !isComplete(shardsOf.get(name) ?? []));
  return { unknown, incomplete };
}

const projects = (playwrightConfig.projects ?? []).map(project => project.name ?? '');
const entries = jobs.e2e?.strategy?.matrix?.include ?? [];

describe('CI time budget', () => {
  it('CI-001 verify and e2e have no needs, and deploy waits for both', () => {
    expect(needsOf(jobs.verify)).toEqual([]);
    expect(needsOf(jobs.e2e)).toEqual([]);
    expect(needsOf(jobs.deploy)).toEqual(expect.arrayContaining(['verify', 'e2e']));
  });

  it('CI-002 every job has a timeout and the longest chain stops within 5 minutes', () => {
    const ids = Object.keys(jobs).filter(id => id !== 'budget'); // budget only reports, outside the chain
    for (const id of Object.keys(jobs)) expect(jobs[id]['timeout-minutes'], id).toEqual(expect.any(Number));
    expect(Math.max(...ids.map(id => chainMinutes(jobs, id)))).toBeLessThanOrEqual(LIMIT_MINUTES);
  });

  it('CI-003 the 120 s warning is a budget job that always runs and blocks nothing', () => {
    expect(String(workflow.env?.WARN_SECONDS)).toBe('120');
    expect(jobs.budget?.if).toContain('always()');
    for (const job of Object.values(jobs)) expect(needsOf(job)).not.toContain('budget');
  });

  it('CI-004 every project runs in exactly one group, or in every shard of one set', () => {
    expect(entries.length).toBeGreaterThan(0);
    expect(coverage(entries, projects)).toEqual({ unknown: [], incomplete: [] });
  });

  it('CI-005 the browser image is the one of the installed Playwright', () => {
    expect(jobs.e2e.container?.image).toMatch(new RegExp(`:v${version.replaceAll('.', '\\.')}-`));
  });
});
