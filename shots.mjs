// Re-render the entry's screenshots (Node 22, standard library plus the Playwright bundled
// with the Muse image). It builds out/ with main.ts, then opens the dashboard in the provisioned
// Chromium through the Hatch sandbox launcher and saves three JPEGs to screenshots/:
// the board, a protocol's detail view and the Hot filter. Usage: node shots.mjs
import { chromium } from '/opt/muse/assets/spaces/ts-runtime/dist/node_modules/playwright/index.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const POLICY_PATH = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = createHash('sha256').update(readFileSync(POLICY_PATH)).digest('hex');

execFileSync('node', ['main.ts', '--input', '../token-radar-01-kit/input/snapshot.json'], {
  cwd: here,
  env: { ...process.env, MAKEFUN_OUTPUT_DIR: join(here, 'out') },
  stdio: 'inherit',
});

const browser = await chromium.launch({
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [
    '--disable-sync', '--disable-domain-reliability', '--disable-component-update',
    '--disable-http2', '--disable-quic',
    `--hatch-webgl-allowed-domains-file=${POLICY_PATH}`,
    `--hatch-webgl-allowed-domains-sha256=${policySha}`,
    `--hatch-sandbox-read=${join(here, 'out')}`,
    '--force-device-scale-factor=1',
  ],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
page.on('pageerror', (e) => console.log('PAGE ERROR:', e.message));

const shots = [
  { file: '1-board.jpg', url: `file://${join(here, 'out/dashboard/index.html')}?shot=1` },
  { file: '2-detail.jpg', url: `file://${join(here, 'out/dashboard/index.html')}?shot=2#p=steakhouse-financial` },
  { file: '3-filtered.jpg', url: `file://${join(here, 'out/dashboard/index.html')}?shot=3#tab=hot` },
];
for (const s of shots) {
  await page.goto(s.url, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(here, 'screenshots', s.file), type: 'jpeg', quality: 82 });
  console.log('wrote screenshots/' + s.file);
}
await browser.close();

// The new screenshots change the dossier, so build once more to rebuild it from them.
execFileSync('node', ['main.ts', '--input', '../token-radar-01-kit/input/snapshot.json'], {
  cwd: here,
  env: { ...process.env, MAKEFUN_OUTPUT_DIR: join(here, 'out') },
  stdio: 'inherit',
});
console.log('done');
