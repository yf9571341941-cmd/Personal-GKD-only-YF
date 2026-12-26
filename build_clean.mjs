import fs from 'node:fs';
import JSON5 from 'json5';

const source = JSON5.parse(fs.readFileSync('gkd/oklazeno.json5', 'utf8'));
const upstreamVersion = source.version ?? 0;

// Only replace subscription identity and publication endpoints.
// categories, globalGroups and apps are retained from the upstream source.
source.id = 957134;
source.name = '专属订阅';
source.author = 'oklazeno';
const base = 'https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/';
source.updateUrl = base + 'gkd.json5';
source.checkUpdateUrl = base + 'gkd.version.json5';
source.supportUri = 'https://github.com/yf9571341941-cmd/Personal-GKD-only-YF/issues';

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/gkd.json5', JSON.stringify(source) + '\n');
fs.writeFileSync('dist/gkd.version.json5', JSON.stringify({ id: 957134, version: upstreamVersion }) + '\n');

const published = JSON5.parse(fs.readFileSync('dist/gkd.json5', 'utf8'));
for (const field of ['categories', 'globalGroups', 'apps']) {
  if (JSON.stringify(published[field]) !== JSON.stringify(source[field])) {
    throw new Error('Upstream rule content unexpectedly changed: ' + field);
  }
}
const appGroups = source.apps.reduce((n, app) => n + (app.groups?.length ?? 0), 0);
const appRules = source.apps.reduce((n, app) => n + (app.groups ?? []).reduce((m, group) => m + (group.rules?.length ?? 0), 0), 0);
console.log(`Clean upstream build passed: apps=${source.apps.length}, globalGroups=${source.globalGroups.length}, appGroups=${appGroups}, appRules=${appRules}, version=${upstreamVersion}`);
