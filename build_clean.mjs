import fs from 'node:fs';
import JSON5 from 'json5';

// The standalone subscription contains ONLY user-owned rules in custom/gkd.json5.
// source/gkd.json5 supplies subscription metadata only; no upstream apps/rules,
// merge operations, exclusions, group renames or upstream synchronization are used.
const metadata = JSON5.parse(fs.readFileSync('source/gkd.json5', 'utf8'));
const custom = JSON5.parse(fs.readFileSync('custom/gkd.json5', 'utf8'));

if (!Array.isArray(custom.apps)) throw new Error('custom.apps must be an array');
const clone = value => JSON.parse(JSON.stringify(value));
const canonical = value => {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort()
    .map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
};
const ruleFingerprint = rule => canonical({
  matches: typeof rule === 'string' ? rule : rule?.matches ?? null,
  action: typeof rule === 'string' ? 'click' : rule?.action ?? 'click'
});

const apps = clone(custom.apps);
const appIds = new Set();
for (const app of apps) {
  if (!app || typeof app.id !== 'string' || !app.id.trim()) {
    throw new Error('每个个人规则 APP 都必须有有效的包名 id');
  }
  if (appIds.has(app.id)) throw new Error('个人规则中存在重复 APP: ' + app.id);
  appIds.add(app.id);
  if (!Array.isArray(app.groups)) throw new Error('APP 缺少 groups 数组: ' + app.id);

  const groupNames = new Set();
  const groupKeys = new Set();
  let nextGroupKey = 0;
  for (const group of app.groups) {
    if (!group || typeof group.name !== 'string' || !group.name.trim()) {
      throw new Error('规则组缺少有效名称: ' + app.id);
    }
    if (groupNames.has(group.name)) throw new Error('同一 APP 下存在重名规则组: ' + app.id + '/' + group.name);
    groupNames.add(group.name);
    if (!Array.isArray(group.rules) || group.rules.length === 0) {
      throw new Error('规则组必须至少包含一条规则: ' + app.id + '/' + group.name);
    }
    if (!Number.isInteger(group.key) || group.key < 0 || groupKeys.has(group.key)) {
      while (groupKeys.has(nextGroupKey)) nextGroupKey++;
      group.key = nextGroupKey++;
    }
    groupKeys.add(group.key);

    const ruleKeys = new Set();
    const fingerprints = new Set();
    let nextRuleKey = 0;
    for (const rule of group.rules) {
      if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
        throw new Error('规则必须是对象: ' + app.id + '/' + group.name);
      }
      const hasSelector = ['matches', 'anyMatches', 'allMatches'].some(field => {
        const value = rule[field];
        return typeof value === 'string' || (Array.isArray(value) && value.length > 0 && value.every(x => typeof x === 'string'));
      });
      if (!hasSelector) throw new Error('规则缺少有效选择器 matches/anyMatches/allMatches: ' + app.id + '/' + group.name);
      const fingerprint = ruleFingerprint(rule);
      if (fingerprints.has(fingerprint)) throw new Error('规则组内存在重复规则: ' + app.id + '/' + group.name);
      fingerprints.add(fingerprint);
      if (!Number.isInteger(rule.key) || rule.key < 0 || ruleKeys.has(rule.key)) {
        while (ruleKeys.has(nextRuleKey)) nextRuleKey++;
        rule.key = nextRuleKey++;
      }
      ruleKeys.add(rule.key);
      if (rule.action == null) rule.action = 'click';
    }
  }
}

// Preserve only subscription identity/metadata. No upstream rule data is copied.
const output = {};
for (const [key, value] of Object.entries(metadata)) {
  if (!['apps', 'categories', 'globalGroups', 'version', 'id', 'name', 'author',
    'updateUrl', 'checkUpdateUrl', 'supportUri'].includes(key)) output[key] = clone(value);
}
output.id = 957134;
output.name = '专属订阅';
output.author = '专属订阅';
output.categories = [];
output.globalGroups = [];
output.apps = apps;

const previousPath = 'dist/gkd.json5';
let previousVersion = Number(metadata.version ?? 1);
let previousPayload = null;
if (fs.existsSync(previousPath)) {
  const previous = JSON5.parse(fs.readFileSync(previousPath, 'utf8'));
  previousVersion = Number(previous.version ?? previousVersion);
  previousPayload = {
    categories: previous.categories ?? [],
    globalGroups: previous.globalGroups ?? [],
    apps: previous.apps ?? []
  };
}
if (!Number.isSafeInteger(previousVersion) || previousVersion < 1) {
  throw new Error('当前已发布订阅版本号无效');
}
const nextPayload = { categories: [], globalGroups: [], apps };
const rulesChanged = previousPayload == null || canonical(previousPayload) !== canonical(nextPayload);
const version = rulesChanged ? previousVersion + 1 : previousVersion;

output.version = version;
const base = 'https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/';
output.updateUrl = base + 'gkd.json5';
output.checkUpdateUrl = base + 'gkd.version.json5';
output.supportUri = 'https://github.com/yf9571341941-cmd/Personal-GKD-only-YF/issues';

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/gkd.json5', JSON.stringify(output) + '\n');
fs.writeFileSync('dist/gkd.version.json5', JSON.stringify({ id: 957134, version }) + '\n');

const published = JSON5.parse(fs.readFileSync('dist/gkd.json5', 'utf8'));
if (canonical(published.apps) !== canonical(apps)) throw new Error('发布文件与个人规则源文件不一致');
const appGroups = apps.reduce((n, app) => n + app.groups.length, 0);
const appRules = apps.reduce((n, app) => n + app.groups.reduce((m, group) => m + group.rules.length, 0), 0);
console.log(`Personal-only build passed: apps=${apps.length}, groups=${appGroups}, rules=${appRules}, version=${version}, rulesChanged=${rulesChanged}`);
