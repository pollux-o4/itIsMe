import { execFileSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { defineConfig, type Project } from '@playwright/test';

// The OS picks a free port once; workers evaluate this file again and reuse it from the environment.
process.env.E2E_PORT ??= execFileSync(process.execPath, ['-e',
  "const s=require('node:net').createServer().listen(0,'127.0.0.1',()=>{process.stdout.write(String(s.address().port));s.close()})"], { encoding: 'utf8' });
const baseURL = `http://127.0.0.1:${process.env.E2E_PORT}/itIsMe/`;

const PROJECTS: Record<string, Project['use']> = {
  ...Object.fromEntries([320, 390, 1024, 1440].map(width => [`chromium-${width}`, { browserName: 'chromium' as const, viewport: { width, height: 900 } }])),
  'webkit-mobile': { browserName: 'webkit', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  'firefox-desktop': { browserName: 'firefox', viewport: { width: 1440, height: 900 } },
};

// Layout depends on width, so a spec runs in every project unless listed: behaviour that does not runs once per engine,
// and what one browser settles for all (the fixed canvas, stored choices) runs there.
const ENGINES = ['chromium-1440', 'webkit-mobile', 'firefox-desktop'];
const ONLY_IN: Record<string, string[]> = {
  'story.spec.ts': ENGINES,
  'media.spec.ts': ENGINES,
  'slides.spec.ts': ['chromium-1440'],
  'printing.spec.ts': ['chromium-1440'],
  'theme.spec.ts': ['chromium-1440', 'chromium-390'],
  'fullscreen.spec.ts': ['chromium-1440', 'chromium-390'],
  ...(process.env.SHOTS ? {} : { 'shots.spec.ts': [] }),
};

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // Each worker is a whole browser, so half the cores; 8 is the most that was measured (58 s against 64 s with 6).
  workers: Math.min(8, Math.max(2, availableParallelism() >> 1)),
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: 'output/playwright', open: 'never' }]],
  outputDir: 'output/test-results',
  // Recording costs a third of the run, so only CI, where a failure cannot be replayed, records; locally add --trace on.
  use: { baseURL, trace: process.env.CI ? 'retain-on-failure' : 'off', screenshot: 'only-on-failure' },
  projects: Object.entries(PROJECTS).map(([name, use]) => ({
    name, use, testIgnore: Object.keys(ONLY_IN).filter(spec => !ONLY_IN[spec].includes(name)).map(spec => `**/${spec}`),
  })),
  webServer: {
    command: `pnpm exec astro preview --host 127.0.0.1 --port ${process.env.E2E_PORT} --ignore-lock`,
    url: baseURL,
    reuseExistingServer: false,
    stderr: 'pipe',
  },
});
