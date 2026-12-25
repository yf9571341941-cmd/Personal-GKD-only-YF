# 专属订阅

这是独立的个人 GKD 订阅仓库。订阅显示名称为 **专属订阅**，订阅 ID 固定为 `957134`。

## 订阅地址

主订阅：

```
https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/gkd.json5
```

版本检查：

```
https://raw.githubusercontent.com/yf9571341941-cmd/Personal-GKD-only-YF/main/dist/gkd.version.json5
```

## 规则来源与优先级

1. `custom/gkd.json5`：由“规则添加”APP 上传并经用户确认的个人规则，最高优先级。
2. `oklazeno`：`https://cdn.jsdelivr.net/gh/oklazeno/gkd-subscription@main/gkd.json5`，作为上游补充来源。

个人规则先进入合并流程。上游同组规则只能补充，不得覆盖个人规则。历史删除/排除清单不会自动迁入本仓库。任何不安全的依赖重映射或校验失败都会阻止发布，不会静默发布不完整订阅。

## 构建与发布

GitHub Actions 在推送、每日定时或手动触发时运行：
- 下载指定上游订阅；
- 读取并保护 APP 上传的个人规则；
- 执行规则合并、Key/preKeys 完整性检查；
- 使用 GKD 官方选择器解析器校验；
- 通过全部检查后才发布 `dist/gkd.json5` 和 `dist/gkd.version.json5`。

只有公开发布文件中的版本号确实更新后，APP 才应向用户报告订阅更新成功。

旧仓库 `My-GKD-Subscription` 保留，不由本项目修改。
