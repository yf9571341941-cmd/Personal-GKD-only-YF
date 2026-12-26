import json
import json5
from pathlib import Path

source = json5.loads(Path("gkd/oklazeno.json5").read_text(encoding="utf-8"))
source_version = source.get("version", 0)

# 仅替换订阅身份与发布地址；所有上游分类、全局规则、应用及规则内容原样保留。
source["id"] = 957134
source["name"] = "专属订阅"
source["author"] = "oklazeno"
base = "https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/"
source["updateUrl"] = base + "gkd.json5"
source["checkUpdateUrl"] = base + "gkd.version.json5"
source["supportUri"] = "https://github.com/yf9571341941-cmd/Personal-GKD-only-YF/issues"

Path("dist").mkdir(exist_ok=True)
Path("dist/gkd.json5").write_text(
    json.dumps(source, ensure_ascii=False, separators=(",", ":")) + "\n",
    encoding="utf-8",
)
Path("dist/gkd.version.json5").write_text(
    json.dumps({"id": 957134, "version": source_version}, ensure_ascii=False) + "\n",
    encoding="utf-8",
)

# 发布前做来源一致性检查：规则主体必须与指定上游完全一致，禁止个人规则混入。
published = json.loads(Path("dist/gkd.json5").read_text(encoding="utf-8"))
for field in ("categories", "globalGroups", "apps"):
    if published.get(field) != source.get(field):
        raise SystemExit(f"上游规则主体发生非预期变化: {field}")
print(
    "Clean upstream build passed:",
    f"apps={len(source.get('apps', []))}",
    f"globalGroups={len(source.get('globalGroups', []))}",
    f"appGroups={sum(len(a.get('groups', [])) for a in source.get('apps', []))}",
    f"appRules={sum(len(g.get('rules', [])) for a in source.get('apps', []) for g in a.get('groups', []))}",
    f"version={source_version}",
)
