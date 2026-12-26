import fs from 'node:fs';
import JSON5 from 'json5';

// Restore the repository's own complete snapshot as the published subscription.
// custom/gkd.json5 is intentionally NOT merged: it currently contains 15 unrelated
// APP entries that were mistakenly published as the entire subscription.
// Keep that file untouched as a recoverable record; source/gkd.json5 is authoritative.
const snapshot = JSON5.parse(fs.readFileSync('source/gkd.json5', 'utf8'));
if (!Array.isArray(snapshot.apps) || snapshot.apps.length < 1000) {
  throw new Error('原始完整快照校验失败：APP 数量不足，停止发布');
}
if (!Array.isArray(snapshot.categories) || !Array.isArray(snapshot.globalGroups)) {
  throw new Error('原始完整快照缺少 categories/globalGroups，停止发布');
}

const clone = value => JSON.parse(JSON.stringify(value));
const canonical = value => {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort()
    .map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
};

const output = clone(snapshot);
output.id = 957135;
output.name = '专属订阅';
output.author = '专属订阅';

const previousPath = 'dist/gkd.json5';
let previousVersion = Number(snapshot.version ?? 1);
if (fs.existsSync('dist/gkd.version.json5')) {
  try {
    const versionMeta = JSON5.parse(fs.readFileSync('dist/gkd.version.json5', 'utf8'));
    if (versionMeta.id === 957135 && Number.isSafeInteger(Number(versionMeta.version))) previousVersion = Number(versionMeta.version);
  } catch { /* ignore malformed metadata; retain snapshot version */ }
}
let previousPayload = null;
if (fs.existsSync(previousPath)) {
  try {
    const previous = JSON5.parse(fs.readFileSync(previousPath, 'utf8'));
    previousVersion = Math.max(previousVersion, Number(previous.version ?? previousVersion));
    previousPayload = {
      categories: previous.categories ?? [],
      globalGroups: previous.globalGroups ?? [],
      apps: previous.apps ?? []
    };
  } catch { /* malformed prior candidate is not a valid baseline */ }
}
if (!Number.isSafeInteger(previousVersion) || previousVersion < 1) {
  throw new Error('当前已发布订阅版本号无效');
}

const nextPayload = {
  categories: output.categories ?? [],
  globalGroups: output.globalGroups ?? [],
  apps: output.apps
};
const rulesChanged = previousPayload == null || canonical(previousPayload) !== canonical(nextPayload);
const version = rulesChanged ? previousVersion + 1 : previousVersion;
output.version = version;

const base = 'https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/';
output.updateUrl = base + 'gkd.json5';
output.checkUpdateUrl = base + 'gkd.version.json5';
output.supportUri = 'https://github.com/yf9571341941-cmd/Personal-GKD-only-YF/issues';

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/gkd.json5', JSON.stringify(output) + '\\n');
fs.writeFileSync('dist/gkd.version.json5', JSON.stringify({ id: 957135, version }) + '\\n');

const published = JSON5.parse(fs.readFileSync('dist/gkd.json5', 'utf8'));
if (canonical(published.apps) !== canonical(snapshot.apps) ||
    canonical(published.categories) !== canonical(snapshot.categories) ||
    canonical(published.globalGroups) !== canonical(snapshot.globalGroups)) {
  throw new Error('发布文件与仓库原始完整快照不一致');
}
const appGroups = output.apps.reduce((n, app) => n + (app.groups?.length ?? 0), 0);
const appRules = output.apps.reduce((n, app) => n + (app.groups ?? [])
  .reduce((m, group) => m + (group.rules?.length ?? 0), 0), 0);
const globalRules = output.globalGroups.reduce((n, group) => n + (group.rules?.length ?? 0), 0);
console.log(`Full snapshot restore passed: apps=${output.apps.length}, appGroups=${appGroups}, appRules=${appRules}, globalGroups=${output.globalGroups.length}, globalRules=${globalRules}, version=${version}, rulesChanged=${rulesChanged}`);
