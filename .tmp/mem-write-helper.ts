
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
  const content = (payload.tags ? payload.tags + ' ' : '') + payload.text + '\n' + marker;
  const plugin = initPlugin({ stateDir: payload.stateDir, workspaceDir: payload.workspaceDir, config: pluginConfig, log: console });
  plugin.onConversationTurn([{ role: 'assistant', content }], payload.sessionKey, payload.owner);
  await plugin.flush();
  await plugin.shutdown();
  console.log(JSON.stringify({ ok: true, backend: 'memos-plugin-bridge', owner: payload.owner, sessionKey: payload.sessionKey, marker }));
})().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
