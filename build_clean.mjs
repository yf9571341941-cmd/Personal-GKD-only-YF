import fs from 'node:fs';
import JSON5 from 'json5';

// The repository snapshot is the immutable base. Only the isolated incoming
// file is eligible for future APP uploads. The legacy custom/gkd.json5 file is
// deliberately excluded because it contains unrelated historical entries.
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

// Merge only fresh APP uploads. Never read custom/gkd.json5 here.
const incomingPath = 'incoming/gkd.json5';
let incoming = { apps: [] };
if (fs.existsSync(incomingPath)) {
  incoming = JSON5.parse(fs.readFileSync(incomingPath, 'utf8'));
}
if (!incoming || !Array.isArray(incoming.apps)) {
  throw new Error('incoming/gkd.json5 格式无效，停止发布');
}
for (const incomingApp of incoming.apps) {
  if (!incomingApp || typeof incomingApp.id !== 'string' || !incomingApp.id.trim() ||
      !Array.isArray(incomingApp.groups)) {
    throw new Error('上传规则缺少有效 APP ID 或 groups，停止发布');
  }
  let targetApp = output.apps.find(app => app.id === incomingApp.id);
  if (!targetApp) {
    targetApp = { id: incomingApp.id, name: incomingApp.name || incomingApp.id, groups: [] };
    output.apps.push(targetApp);
  }
  if (!Array.isArray(targetApp.groups)) targetApp.groups = [];
  const usedKeys = new Set();
  for (const group of targetApp.groups) {
    for (const rule of group.rules || []) {
      if (Number.isInteger(rule.key)) usedKeys.add(rule.key);
    }
  }
  let nextKey = usedKeys.size ? Math.max(...usedKeys) + 1 : 0;
  for (const incomingGroup of incomingApp.groups) {
    if (!incomingGroup || typeof incomingGroup.name !== 'string' ||
        !Array.isArray(incomingGroup.rules)) {
      throw new Error(`APP ${incomingApp.id} 存在无效规则组，停止发布`);
    }
    let targetGroup = targetApp.groups.find(group => group.name === incomingGroup.name);
    if (!targetGroup) {
      targetGroup = clone(incomingGroup);
      targetGroup.rules = [];
      targetApp.groups.push(targetGroup);
    }
    if (typeof targetGroup.rules === 'string') {
      // Preserve legacy single-selector groups when appending new rules.
      const legacyRule = { matches: targetGroup.rules };
      for (const field of ['snapshotUrls', 'exampleUrls', 'excludeMatches', 'excludeSnapshotUrls']) {
        if (targetGroup[field] !== undefined) legacyRule[field] = clone(targetGroup[field]);
      }
      targetGroup.rules = [legacyRule];
    } else if (!Array.isArray(targetGroup.rules)) {
      targetGroup.rules = [];
    }
    for (const incomingRule of incomingGroup.rules) {
      if (!incomingRule || typeof incomingRule !== 'object' || !incomingRule.matches) {
        throw new Error(`APP ${incomingApp.id} / ${incomingGroup.name} 存在无效规则，停止发布`);
      }
      const duplicate = targetGroup.rules.some(rule =>
        canonical(rule.matches) === canonical(incomingRule.matches) &&
        (rule.action || 'click') === (incomingRule.action || 'click')
      );
      if (duplicate) continue;
      const rule = clone(incomingRule);
      while (usedKeys.has(nextKey)) nextKey++;
      rule.key = nextKey;
      usedKeys.add(nextKey++);
      targetGroup.rules.push(rule);
    }
  }
}

const previousPath = 'dist/gkd.json5';
let previousVersion = Number(snapshot.version ?? 1);
if (fs.existsSync('dist/gkd.version.json5')) {
  try {
    const versionMeta = JSON5.parse(fs.readFileSync('dist/gkd.version.json5', 'utf8'));
    if (versionMeta.id === 957135 && Number.isSafeInteger(Number(versionMeta.version))) previousVersion = Number(versionMeta.version);
  } catch { /* retain snapshot version as fallback */ }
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
fs.writeFileSync('dist/gkd.json5', JSON.stringify(output) + '\n');
fs.writeFileSync('dist/gkd.version.json5', JSON.stringify({ id: 957135, version }) + '\n');

const published = JSON5.parse(fs.readFileSync('dist/gkd.json5', 'utf8'));
if (canonical(published.apps) !== canonical(output.apps) ||
    canonical(published.categories) !== canonical(snapshot.categories) ||
    canonical(published.globalGroups) !== canonical(snapshot.globalGroups)) {
  throw new Error('发布文件结构核验失败');
}
const appGroups = output.apps.reduce((n, app) => n + (app.groups?.length ?? 0), 0);
const appRules = output.apps.reduce((n, app) => n + (app.groups ?? [])
  .reduce((m, group) => m + (group.rules?.length ?? 0), 0), 0);
const globalRules = output.globalGroups.reduce((n, group) => n + (group.rules?.length ?? 0), 0);
console.log(`Full snapshot + isolated incoming passed: apps=${output.apps.length}, appGroups=${appGroups}, appRules=${appRules}, globalGroups=${output.globalGroups.length}, globalRules=${globalRules}, version=${version}, rulesChanged=${rulesChanged}`);
