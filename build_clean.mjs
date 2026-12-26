import fs from 'node:fs';
import JSON5 from 'json5';

// Build exclusively from the committed local snapshot plus the separately
// maintained user-owned custom rules. No upstream repository is contacted.
const source = JSON5.parse(fs.readFileSync('source/gkd.json5', 'utf8'));
const customPath = 'custom/gkd.json5';
const custom = fs.existsSync(customPath)
  ? JSON5.parse(fs.readFileSync(customPath, 'utf8'))
  : { apps: [] };

if (!Array.isArray(source.apps)) throw new Error('source.apps must be an array');
if (custom.apps != null && !Array.isArray(custom.apps)) {
  throw new Error('custom.apps must be an array');
}

const clone = value => JSON.parse(JSON.stringify(value));
const ruleFingerprint = rule => JSON.stringify({
  matches: rule?.matches ?? null,
  action: rule?.action ?? 'click'
});

// Merge user-owned rules first. User rule definitions and group settings win;
// base snapshot rules are retained and are never overwritten by custom data.
for (const customApp of custom.apps ?? []) {
  if (!customApp || typeof customApp.id !== 'string' || !customApp.id.trim()) {
    throw new Error('A custom app is missing a valid package id');
  }
  if (!Array.isArray(customApp.groups)) {
    throw new Error(`custom app ${customApp.id} must contain a groups array`);
  }

  let app = source.apps.find(item => item.id === customApp.id);
  if (!app) {
    app = { ...clone(customApp), groups: [] };
    source.apps.push(app);
  }
  if (!Array.isArray(app.groups)) app.groups = [];

  let nextGroupKey = Math.max(-1, ...app.groups
    .map(group => Number.isInteger(group.key) ? group.key : -1)) + 1;
  const usedRuleKeys = new Set();
  for (const group of app.groups) {
    for (const rule of Array.isArray(group.rules) ? group.rules : []) {
      if (Number.isInteger(rule?.key)) usedRuleKeys.add(rule.key);
    }
  }
  let nextRuleKey = Math.max(-1, ...usedRuleKeys) + 1;
  const newGroups = [];

  for (const customGroup of customApp.groups) {
    if (!customGroup || typeof customGroup.name !== 'string' || !customGroup.name.trim()) {
      throw new Error(`A custom group in ${customApp.id} is missing a valid name`);
    }
    if (!Array.isArray(customGroup.rules)) {
      throw new Error(`Custom group "${customGroup.name}" in ${customApp.id} must contain a rules array`);
    }

    const baseGroup = app.groups.find(group => group.name === customGroup.name);
    const target = baseGroup ?? clone(customGroup);
    if (baseGroup) {
      // Keep the base group's key stable; custom group settings take precedence.
      for (const [key, value] of Object.entries(customGroup)) {
        if (key !== 'key' && key !== 'rules') target[key] = clone(value);
      }
    } else {
      target.key = nextGroupKey++;
    }

    const baseRules = baseGroup && Array.isArray(baseGroup.rules) ? baseGroup.rules : [];
    const known = new Set(baseRules.map(ruleFingerprint));
    const customRules = [];
    for (const originalRule of customGroup.rules) {
      if (!originalRule || typeof originalRule !== 'object' || Array.isArray(originalRule)) {
        throw new Error(`Invalid custom rule in "${customGroup.name}" (${customApp.id})`);
      }
      const fingerprint = ruleFingerprint(originalRule);
      if (known.has(fingerprint)) continue;
      const rule = clone(originalRule);
      if (!Number.isInteger(rule.key) || usedRuleKeys.has(rule.key)) {
        while (usedRuleKeys.has(nextRuleKey)) nextRuleKey++;
        rule.key = nextRuleKey++;
      }
      usedRuleKeys.add(rule.key);
      known.add(fingerprint);
      customRules.push(rule);
    }

    target.rules = [...customRules, ...baseRules.map(clone)];
    if (baseGroup) {
      // The user-authored rules are evaluated before the retained snapshot rules.
      baseGroup.rules = target.rules;
      for (const [key, value] of Object.entries(target)) {
        if (key !== 'rules') baseGroup[key] = value;
      }
    } else {
      target.rules = [...customRules, ...(target.rules ?? []).filter(rule => !customRules.includes(rule))];
      newGroups.push(target);
    }
  }
  if (newGroups.length) app.groups = [...newGroups, ...app.groups];
}

const previousPath = 'dist/gkd.json5';
let previousVersion = Number(source.version ?? 1);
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
  throw new Error('The previously published subscription version is invalid');
}

const nextPayload = {
  categories: source.categories ?? [],
  globalGroups: source.globalGroups ?? [],
  apps: source.apps
};
const rulesChanged = previousPayload == null ||
  JSON.stringify(previousPayload) !== JSON.stringify(nextPayload);
const version = rulesChanged ? previousVersion + 1 : previousVersion;

// Keep subscription identity and self-hosted endpoints fixed.
source.id = 957134;
source.name = '专属订阅';
source.author = '专属订阅';
source.version = version;
const base = 'https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/';
source.updateUrl = base + 'gkd.json5';
source.checkUpdateUrl = base + 'gkd.version.json5';
source.supportUri = 'https://github.com/yf9571341941-cmd/Personal-GKD-only-YF/issues';

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/gkd.json5', JSON.stringify(source) + '\\n');
fs.writeFileSync('dist/gkd.version.json5', JSON.stringify({ id: 957134, version }) + '\\n');

const published = JSON5.parse(fs.readFileSync('dist/gkd.json5', 'utf8'));
for (const field of ['categories', 'globalGroups', 'apps']) {
  if (JSON.stringify(published[field]) !== JSON.stringify(source[field])) {
    throw new Error('Published rule content differs from validated candidate: ' + field);
  }
}
const appGroups = source.apps.reduce((n, app) => n + (app.groups?.length ?? 0), 0);
const appRules = source.apps.reduce((n, app) => n + (app.groups ?? []).reduce(
  (m, group) => m + (Array.isArray(group.rules) ? group.rules.length : group.rules ? 1 : 0), 0
), 0);
console.log(`Standalone build passed: apps=${source.apps.length}, globalGroups=${source.globalGroups.length}, appGroups=${appGroups}, appRules=${appRules}, customApps=${custom.apps?.length ?? 0}, version=${version}, rulesChanged=${rulesChanged}`);
