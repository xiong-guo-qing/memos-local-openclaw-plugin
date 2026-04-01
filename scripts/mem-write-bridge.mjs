#!/usr/bin/env node
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const pluginRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const helperTs = path.join(pluginRoot, '.tmp', 'mem-write-helper.ts');

function parseArgs(argv) {
  const out = { text: '', tags: '', sessionKey: '', owner: 'agent:main', workspaceDir: process.cwd(), stateDir: path.join(os.homedir(), '.openclaw') };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    const next = argv[i + 1];
    if (a === '--text') { out.text = next || ''; i++; }
    else if (a === '--tags') { out.tags = next || ''; i++; }
    else if (a === '--session-key') { out.sessionKey = next || ''; i++; }
    else if (a === '--owner') { out.owner = next || 'agent:main'; i++; }
    else if (a === '--workspace') { out.workspaceDir = next || out.workspaceDir; i++; }
    else if (a === '--state-dir') { out.stateDir = next || out.stateDir; i++; }
  }
  return out;
}

const args = parseArgs(process.argv);
if (!args.text) {
  console.error('missing --text');
  process.exit(1);
}
if (!args.sessionKey) {
  args.sessionKey = `mem-cli-${new Date().toISOString().slice(0,10)}`;
}

fs.mkdirSync(path.dirname(helperTs), { recursive: true });
fs.writeFileSync(helperTs, `
import fs from 'fs';
import path from 'path';
import { initPlugin } from '../src/index.ts';

(async () => {
  const payload = JSON.parse(process.env.MEM_WRITE_PAYLOAD || '{}');
  const cfgPath = path.join(payload.stateDir, 'openclaw.json');
  let pluginConfig = {};
  try {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    pluginConfig = cfg?.plugins?.entries?.['memos-local-openclaw-plugin']?.config || {};
  } catch {}

  const marker = '[mem-cli:' + Date.now() + ']';
  const content = (payload.tags ? payload.tags + ' ' : '') + payload.text + '\\n' + marker;
  const plugin = initPlugin({ stateDir: payload.stateDir, workspaceDir: payload.workspaceDir, config: pluginConfig, log: console });
  plugin.onConversationTurn([{ role: 'assistant', content }], payload.sessionKey, payload.owner);
  await plugin.flush();
  await plugin.shutdown();
  console.log(JSON.stringify({ ok: true, backend: 'memos-plugin-bridge', owner: payload.owner, sessionKey: payload.sessionKey, marker }));
})().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
`, 'utf8');

const result = spawnSync('npx', ['-y', 'tsx', helperTs], {
  cwd: pluginRoot,
  encoding: 'utf8',
  env: {
    ...process.env,
    MEM_WRITE_PAYLOAD: JSON.stringify(args),
  },
});

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
process.exit(result.status ?? 1);
