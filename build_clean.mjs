import fs from 'node:fs';
import crypto from 'node:crypto';
import JSON5 from 'json5';

// Build exclusively from the committed local snapshot plus user-owned rules
// and management settings. No upstream subscription is contacted.
const source = JSON5.parse(fs.readFileSync('source/gkd.json5', 'utf8'));
const readJson = (path, fallback) => fs.existsSync(path)
  ? JSON.parse(fs.readFileSync(path, 'utf8')) : fallback;
const custom = fs.existsSync('custom/gkd.json5')
  ? JSON5.parse(fs.readFileSync('custom/gkd.json5', 'utf8')) : { apps: [] };
const exclusions = readJson('management/exclusions.json', {});
const nameConfig = readJson('management/group-name-overrides.json', { overrides: [] });
const mergeConfig = readJson('management/merge-operations.json', {
  ruleMerges: [], groupMerges: [], selectorRepairs: []
});

if (!Array.isArray(source.apps)) throw new Error('source.apps must be an array');
if (custom.apps != null && !Array.isArray(custom.apps)) throw new Error('custom.apps must be an array');

const clone = value => JSON.parse(JSON.stringify(value));
const asRules = value => value == null ? [] : Array.isArray(value) ? value
  : (typeof value === 'string' || (typeof value === 'object' && value !== null)) ? [value] : [];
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
const managementRuleFingerprint = rule => {
  let value;
  if (typeof rule === 'string') value = { matches: rule };
  else if (rule && typeof rule === 'object' && !Array.isArray(rule)) {
    value = clone(rule);
    for (const key of ['key', 'name', 'desc', 'snapshotUrls', 'excludeSnapshotUrls', 'exampleUrls']) delete value[key];
  } else value = { invalid_rule: rule };
  return crypto.createHash('sha256').update(canonical(value), 'utf8').digest('hex');
};
const pairKey = (appId, groupName) => appId + '\u0000' + groupName;
const tripleKey = (appId, groupName, fingerprint) => pairKey(appId, groupName) + '\\u0000' + fingerprint;
const excludedApps = new Set(exclusions.excludedApps ?? []);
const deletedApps = new Set(exclusions.deletedApps ?? []);
const excludedGroups = new Set((exclusions.excludedGroups ?? []).map(x => pairKey(x.appId, x.groupName)));
const deletedGroups = new Set((exclusions.deletedGroups ?? []).map(x => pairKey(x.appId, x.groupName)));
const excludedRules = new Set((exclusions.excludedRules ?? []).map(x => tripleKey(x.appId, x.groupName, x.fingerprint)));
const deletedRules = new Set((exclusions.deletedRules ?? []).map(x => tripleKey(x.appId, x.groupName, x.fingerprint)));
const customApps = new Map((custom.apps ?? []).map(app => [app.id, app]));
const nameOverrides = new Map();
for (const item of nameConfig.overrides ?? []) {
  const appId = String(item?.appId ?? '').trim();
  const original = String(item?.originalName ?? '').trim();
  const renamed = String(item?.newName ?? '').trim();
  if (appId && original && renamed) nameOverrides.set(pairKey(appId, original), renamed);
}
const appliedNameOverrides = new Set();

// Merge user-owned rules first. User rule definitions and group settings win;
// base snapshot rules are retained and are never overwritten by custom data.
for (const customApp of custom.apps ?? []) {
  if (!customApp || typeof customApp.id !== 'string' || !customApp.id.trim()) {
    throw new Error('A custom app is missing a valid package id');
  }
  if (!Array.isArray(customApp.groups)) throw new Error(`custom app ${customApp.id} must contain a groups array`);

  let app = source.apps.find(item => item.id === customApp.id);
  if (!app) {
    app = { ...clone(customApp), groups: [] };
    source.apps.push(app);
  }
  if (!Array.isArray(app.groups)) app.groups = [];

  let nextGroupKey = Math.max(-1, ...app.groups.map(group =>
    Number.isInteger(group.key) ? group.key : -1)) + 1;
  const usedRuleKeys = new Set();
  for (const group of app.groups) for (const rule of asRules(group.rules)) {
    if (Number.isInteger(rule?.key)) usedRuleKeys.add(rule.key);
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
      for (const [key, value] of Object.entries(customGroup)) {
        if (key !== 'key' && key !== 'rules') target[key] = clone(value);
      }
    } else {
      target.key = nextGroupKey++;
    }

    const baseRules = baseGroup ? asRules(baseGroup.rules) : [];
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
      baseGroup.rules = target.rules;
      for (const [key, value] of Object.entries(target)) {
        if (key !== 'rules') baseGroup[key] = value;
      }
    } else {
      newGroups.push(target);
    }
  }
  if (newGroups.length) app.groups = [...newGroups, ...app.groups];
}

// Apply the existing rule-manager state without losing user-authored reimports.
for (const app of source.apps) {
  const appId = app.id;
  if (excludedApps.has(appId) || deletedApps.has(appId)) {
    app.__omitFromSubscription = true;
    continue;
  }
  const customApp = customApps.get(appId);
  const filteredGroups = [];
  for (const group of app.groups ?? []) {
    const originalName = group.name ?? '未命名规则组';
    const identity = pairKey(appId, originalName);
    if (excludedGroups.has(identity)) continue;
    const customGroup = customApp?.groups?.find(item => item.name === originalName);
    if (deletedGroups.has(identity) && !customGroup) continue;

    const customFingerprints = new Set(asRules(customGroup?.rules).map(managementRuleFingerprint));
    const keptRules = asRules(group.rules).filter(rule => {
      const fingerprint = managementRuleFingerprint(rule);
      const key = tripleKey(appId, originalName, fingerprint);
      if (excludedRules.has(key)) return false;
      if (deletedRules.has(key) && !customFingerprints.has(fingerprint)) return false;
      return true;
    });
    group.rules = keptRules;
    if (keptRules.length) filteredGroups.push(group);
  }
  app.groups = filteredGroups;

  // Apply explicitly saved rule-level merges. Stale fingerprints are skipped
  // without deleting or rewriting their source rules.
  for (const op of mergeConfig.ruleMerges ?? []) {
    if (op?.appId !== appId) continue;
    const group = app.groups.find(item => item.name === op.groupName);
    if (!group) throw new Error(`细分规则合并目标规则组不存在: ${appId}/${op.groupName}`);
    const fingerprints = op.sourceFingerprints ?? [];
    if (fingerprints.length < 2 || new Set(fingerprints).size !== fingerprints.length) {
      throw new Error(`细分规则合并指纹无效: ${appId}/${op.groupName}`);
    }
    const rules = asRules(group.rules);
    const matched = rules.map((rule, index) => ({ rule, index }))
      .filter(item => fingerprints.includes(managementRuleFingerprint(item.rule)));
    if (matched.length !== fingerprints.length) continue;
    const selected = matched.map(item => item.rule);
    if (selected.some(rule => !rule || typeof rule !== 'object' || typeof rule.matches !== 'string' ||
      ['anyMatches', 'allMatches', 'excludeMatches', 'preKeys'].some(key => key in rule))) {
      throw new Error(`细分规则合并只允许简单 matches 规则: ${appId}/${op.groupName}`);
    }
    const selectedKeys = new Set(selected.map(rule => rule.key).filter(Number.isInteger));
    for (const rule of rules) {
      if (!selected.includes(rule) && rule && typeof rule === 'object' && 'preKeys' in rule) {
        const refs = Array.isArray(rule.preKeys) ? rule.preKeys : [rule.preKeys];
        if (refs.some(key => selectedKeys.has(key))) throw new Error(`细分规则合并源 Key 被其他规则引用: ${appId}/${op.groupName}`);
      }
    }
    const behavior = selected.map(rule => {
      const value = clone(rule); delete value.key; delete value.matches; return canonical(value);
    });
    if (new Set(behavior).size !== 1) continue;
    const selectors = [...new Set(selected.map(rule => rule.matches))];
    const merged = clone(op.mergedRule ?? {});
    if (selectors.length < 2 || canonical(merged.anyMatches) !== canonical(selectors) || 'matches' in merged) {
      throw new Error(`细分规则合并结果与源选择器不一致: ${appId}/${op.groupName}`);
    }
    if (selected[0].key != null) merged.key = selected[0].key;
    const mergedBehavior = clone(merged); delete mergedBehavior.key; delete mergedBehavior.anyMatches;
    if (canonical(mergedBehavior) !== behavior[0]) throw new Error(`细分规则合并结果行为字段发生变化: ${appId}/${op.groupName}`);
    const sourceIds = new Set(fingerprints);
    const output = [];
    let inserted = false;
    for (const rule of rules) {
      if (sourceIds.has(managementRuleFingerprint(rule))) {
        if (!inserted) { output.push(merged); inserted = true; }
      } else output.push(rule);
    }
    group.rules = output;
  }

  // Apply explicitly saved group merges, preserving source order and config.
  for (const op of mergeConfig.groupMerges ?? []) {
    if (op?.appId !== appId) continue;
    const names = op.sourceGroupNames ?? [];
    const targetName = String(op.targetName ?? '').trim();
    if (names.length < 2 || new Set(names).size !== names.length || !targetName) {
      throw new Error(`规则组合并配置无效: ${appId}`);
    }
    const selected = app.groups.filter(group => names.includes(group.name));
    if (selected.length !== names.length) throw new Error(`规则组合并源已变化或不存在: ${appId}/${names}`);
    if (app.groups.some(group => group.name === targetName && !selected.includes(group))) {
      throw new Error(`规则组合并目标名称已被占用: ${appId}/${targetName}`);
    }
    const config = group => {
      const value = clone(group);
      for (const key of ['name', 'key', 'rules', 'desc']) delete value[key];
      return canonical(value);
    };
    if (new Set(selected.map(config)).size !== 1) throw new Error(`规则组执行配置不同，不能合并: ${appId}/${names}`);
    if (selected.some(group => asRules(group.rules).some(rule => rule && typeof rule === 'object' && 'preKeys' in rule))) {
      throw new Error(`规则组存在 preKeys 依赖，当前安全模式不允许跨组拼接: ${appId}/${names}`);
    }
    const merged = clone(selected[0]);
    merged.name = targetName;
    merged.rules = selected.flatMap(group => asRules(group.rules).map(clone));
    const keys = merged.rules.map(rule => rule?.key).filter(Number.isInteger);
    if (new Set(keys).size !== keys.length) throw new Error(`规则组合并后 Key 冲突: ${appId}/${names}`);
    const firstIndex = Math.min(...selected.map(group => app.groups.indexOf(group)));
    app.groups = app.groups.filter(group => !selected.includes(group));
    app.groups.splice(firstIndex, 0, merged);
  }

  // Apply fingerprint-guarded selector repairs. Repeated builds are idempotent.
  const boundsPattern = /\[bounds\s*=\s*["'](-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)["']\]/g;
  const repairValue = value => typeof value === 'string'
    ? value.replace(boundsPattern, (_, l, t, r, b) => `[left=${l}][top=${t}][right=${r}][bottom=${b}]`)
    : Array.isArray(value) ? value.map(repairValue) : value;
  for (const op of mergeConfig.selectorRepairs ?? []) {
    if (op?.appId !== appId) continue;
    const group = app.groups.find(item => item.name === op.groupName);
    if (!group) {
      const id = pairKey(appId, op.groupName);
      if (excludedGroups.has(id) || deletedGroups.has(id)) continue;
      throw new Error(`选择器修复目标规则组不存在: ${appId}/${op.groupName}`);
    }
    if (!op.sourceFingerprint || !op.repairedFingerprint) throw new Error(`选择器修复指纹缺失: ${appId}/${op.groupName}`);
    const rules = asRules(group.rules);
    const matches = rules.filter(rule => rule && typeof rule === 'object' &&
      managementRuleFingerprint(rule) === op.sourceFingerprint);
    if (!matches.length) {
      const already = rules.filter(rule => rule && typeof rule === 'object' &&
        managementRuleFingerprint(rule) === op.repairedFingerprint);
      if (already.length === 1) continue;
      const id = tripleKey(appId, op.groupName, op.sourceFingerprint);
      if (excludedRules.has(id) || deletedRules.has(id)) continue;
      throw new Error(`选择器修复源已变化或无法唯一定位: ${appId}/${op.groupName}`);
    }
    if (matches.length !== 1) throw new Error(`选择器修复源指纹不唯一: ${appId}/${op.groupName}`);
    const rule = matches[0];
    let changed = false;
    for (const field of ['matches', 'anyMatches', 'allMatches', 'excludeMatches']) {
      if (field in rule) {
        const updated = repairValue(rule[field]);
        if (canonical(updated) !== canonical(rule[field])) { rule[field] = updated; changed = true; }
      }
    }
    if (!changed || managementRuleFingerprint(rule) !== op.repairedFingerprint) {
      throw new Error(`选择器修复结果与预览指纹不一致: ${appId}/${op.groupName}`);
    }
  }

  const renamedTargets = new Map();
  for (const group of app.groups) {
    const originalName = group.name ?? '未命名规则组';
    const targetName = nameOverrides.get(pairKey(appId, originalName));
    if (!targetName) continue;
    if (renamedTargets.has(targetName) && renamedTargets.get(targetName) !== originalName) {
      throw new Error(`规则组改名冲突: ${appId}/${originalName} -> ${targetName}`);
    }
    renamedTargets.set(targetName, originalName);
    appliedNameOverrides.add(pairKey(appId, originalName));
    group.name = targetName;
  }
}
const missingOverrides = [...nameOverrides.keys()].filter(key => !appliedNameOverrides.has(key));
if (missingOverrides.length) throw new Error('规则组改名目标已不存在，拒绝静默忽略: ' + missingOverrides.join(', '));
source.apps = source.apps.filter(app => !app.__omitFromSubscription);

// Validate per-app group/rule key uniqueness after management transformations.
for (const app of source.apps) {
  const groupKeys = app.groups.map(group => group.key).filter(Number.isInteger);
  if (new Set(groupKeys).size !== groupKeys.length) throw new Error(`规则组 key 重复: ${app.id}`);
  for (const group of app.groups) {
    const ruleKeys = asRules(group.rules)
      .filter(rule => rule && typeof rule === 'object' && Number.isInteger(rule.key))
      .map(rule => rule.key);
    if (new Set(ruleKeys).size !== ruleKeys.length) {
      throw new Error(`规则组内规则 key 重复: ${app.id}/${group.name}`);
    }
  }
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
if (!Number.isSafeInteger(previousVersion) || previousVersion < 1) throw new Error('The previously published subscription version is invalid');
const nextPayload = {
  categories: source.categories ?? [],
  globalGroups: source.globalGroups ?? [],
  apps: source.apps
};
const rulesChanged = previousPayload == null || canonical(previousPayload) !== canonical(nextPayload);
const version = rulesChanged ? previousVersion + 1 : previousVersion;

source.id = 957134;
source.name = '专属订阅';
source.author = '专属订阅';
source.version = version;
const base = 'https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/';
source.updateUrl = base + 'gkd.json5';
source.checkUpdateUrl = base + 'gkd.version.json5';
source.supportUri = 'https://github.com/yf9571341941-cmd/Personal-GKD-only-YF/issues';

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/gkd.json5', JSON.stringify(source) + '\n');
fs.writeFileSync('dist/gkd.version.json5', JSON.stringify({ id: 957134, version }) + '\n');
const published = JSON5.parse(fs.readFileSync('dist/gkd.json5', 'utf8'));
for (const field of ['categories', 'globalGroups', 'apps']) {
  if (canonical(published[field]) !== canonical(source[field])) throw new Error('Published rule content differs from candidate: ' + field);
}
const appGroups = source.apps.reduce((n, app) => n + (app.groups?.length ?? 0), 0);
const appRules = source.apps.reduce((n, app) => n + app.groups.reduce((m, group) => m + asRules(group.rules).length, 0), 0);
console.log(`Standalone build passed: apps=${source.apps.length}, appGroups=${appGroups}, appRules=${appRules}, customApps=${custom.apps?.length ?? 0}, managementRuleMerges=${mergeConfig.ruleMerges?.length ?? 0}, version=${version}, rulesChanged=${rulesChanged}`);
