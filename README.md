# 专属订阅

这是独立的 GKD 订阅仓库。订阅显示名称为 **专属订阅**，订阅 ID 固定为 `957134`。

## 订阅地址

主订阅：

```
https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/gkd.json5
```

版本检查：

```
https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/gkd.version.json5
```

## 规则内容与独立性

- `source/gkd.json5` 保存一份完整的本地规则快照。
- `dist/gkd.json5` 从本地快照构建，规则分类、全局规则和应用规则均按快照原样保留。
- 构建过程只读取本仓库文件，不访问任何外部规则源。
- 不配置上游同步、定时拉取或运行时回源。
- 当前版本不包含个人自定义规则；后续是否添加由用户另行决定。

## 构建与发布

推送仓库变更或手动运行 GitHub Actions 时：
1. 从 `source/gkd.json5` 读取本地快照；
2. 使用 GKD 选择器解析器校验；
3. 通过校验后发布 `dist/gkd.json5` 与 `dist/gkd.version.json5`。

旧仓库 `My-GKD-Subscription` 保持原样，本仓库不会修改它。
