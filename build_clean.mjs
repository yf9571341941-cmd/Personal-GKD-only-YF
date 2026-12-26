import fs from 'node:fs';
import JSON5 from 'json5';

// Build only from the immutable local snapshot committed in this repository.
// No remote source is contacted during build or subscription updates.
const source = JSON5.parse(fs.readFileSync('source/gkd.json5', 'utf8'));
const version = source.version ?? 1;

// Keep all rule data as copied; change only subscription identity and self-hosted endpoints.
source.id = 957134;
source.name = '专属订阅';
source.author = '专属订阅';
const base = 'https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/';
source.updateUrl = base + 'gkd.json5';
source.checkUpdateUrl = base + 'gkd.version.json5';
source.supportUri = 'https://github.com/yf9571341941-cmd/Personal-GKD-only-YF/issues';

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/gkd.json5', JSON.stringify(source) + '\n');
fs.writeFileSync('dist/gkd.version.json5', JSON.stringify({ id: 957134, version }) + '\n');

const published = JSON5.parse(fs.readFileSync('dist/gkd.json5', 'utf8'));
for (const field of ['categories', 'globalGroups', 'apps']) {
  if (JSON.stringify(published[field]) !== JSON.stringify(source[field])) {
    throw new Error('Copied rule content changed unexpectedly: ' + field);
  }
}
const appGroups = source.apps.reduce((n, app) => n + (app.groups?.length ?? 0), 0);
const appRules = source.apps.reduce((n, app) => n + (app.groups ?? []).reduce((m, group) => m + (Array.isArray(group.rules) ? group.rules.length : group.rules ? 1 : 0), 0), 0);
console.log(`Standalone build passed: apps=${source.apps.length}, globalGroups=${source.globalGroups.length}, appGroups=${appGroups}, appRules=${appRules}, version=${version}`);
