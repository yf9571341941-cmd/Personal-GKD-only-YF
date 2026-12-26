# 专属订阅（ID：957134）

这是个人独立 GKD 订阅，只发布 `custom/gkd.json5` 中由用户添加的规则。

## 规则来源与发布

- 规则管理 APP 直接读写 `custom/gkd.json5`。
- 构建只读取个人规则文件；`source/gkd.json5` 仅提供订阅元数据，不会把其中的上游 APP 或规则发布出去。
- 不执行上游订阅合并、同步、过滤、规则组改名或规则拼接。
- 构建时检查 APP 包名、规则组名称、规则结构、选择器字段及 Key；随后使用 GKD 官方选择器解析器检查选择器语法和属性类型。
- 校验通过后发布 `dist/gkd.json5` 和 `dist/gkd.version.json5`。
- 规则实际增删改导致发布内容变化时，版本号在上次成功发布版本基础上递增 1；一次构建只递增一次。内容未变化则不递增，构建失败不发布版本。

## 订阅地址

- 订阅 ID：`957134`
- 主订阅：https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/gkd.json5
- 版本检查：https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/gkd.version.json5

## 规则管理 APP 的 GitHub Token

Fine-grained personal access token 只需授权本仓库：

- `Contents: Read and write`
- Metadata 保持只读（默认）

不需要 Actions 写权限。APP 通过公开构建状态和订阅版本号确认发布结果。
