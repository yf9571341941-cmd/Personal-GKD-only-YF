# GKD 专属订阅（ID：957135）

这是基于独立仓库维护和发布的 GKD 专属订阅。订阅以仓库内的完整规则基线为基础，并将用户通过「规则添加」APP 上传的规则合并后统一发布。

## 仓库文件与职责

- `source/gkd.json5`：构建使用的完整规则基线。
- `incoming/gkd.json5`：「规则添加」APP 的规则上传暂存文件。
- `dist/gkd.json5`：正式发布的 GKD 订阅文件。
- `dist/gkd.version.json5`：正式订阅的版本检查文件。
- 旧路径 `custom/gkd.json5`：已不再作为 APP 上传入口，也不参与当前构建流程。

## 规则合并与保护

- 构建以 `source/gkd.json5` 为基线，只将 `incoming/gkd.json5` 中的待添加规则合并进发布结果。
- 上传规则按 APP 包名及规则组名称归入对应位置；基线中不存在对应 APP 或规则组时，按需创建。
- 基线中已有规则予以保留；对匹配器（`matches`）和动作（`action`）相同的规则执行重复跳过，新规则分配该 APP 内未使用的规则 Key。
- 构建会检查上传文件的基本结构，并验证合并后的订阅结构；校验失败不得发布新版本。
- APP 以公开订阅版本及预期规则是否出现在正式发布文件中确认发布。未能确认发布时，应保留暂存规则，不得提前清除。

## 版本管理

- 订阅 ID：`957135`。
- 正式发布内容发生变化时，版本号在上一次成功发布版本基础上递增 1；一次构建只递增一次。
- 内容未变化时不递增版本；构建或校验失败时不发布新版本。
- 不使用日期时间作为版本号，不随意重置或更改版本格式。

## 订阅地址

- 主订阅：https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/gkd.json5
- 版本检查：https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/gkd.version.json5

## 「规则添加」APP 的 GitHub Token

Fine-grained personal access token 仅需授权本仓库：

- `Contents: Read and write`
- Metadata 保持只读（默认）

APP 通过公开构建状态和订阅版本及规则内容确认发布结果；不应为了上传规则而授予不必要的 Actions 写权限。

## 维护约定

- 用户通过 APP 确认上传的规则必须受到优先保护，不得被基线或其他来源覆盖、误删。
- 修改构建流程前，必须保持上传暂存、规则合并、发布校验和版本管理之间的一致性。
- 任何涉及用户规则删除或改变保护范围的操作，都必须先说明影响并取得用户明确确认。
