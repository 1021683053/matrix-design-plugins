# Matrix Design 插件市场

独立维护社区插件。每个插件在 `plugins/` 下使用一个可读源码目录，市场按批次发布，客户端按需安装单个插件。仓库构建只需要 Node.js 24 和 npm，无需私有源码或额外依赖。

## 开始使用

在 Matrix Design 的「插件中心 → 插件市场」里搜索并安装。也可在 Release 中选择以 `.matrix-plugin.json` 结尾的附件，使用「导入插件」，检查内容和模拟结果后保存。GitHub 自动生成的源码 ZIP 不能直接导入。

首个插件 [双镜头草稿](plugins/shot-pair/) 让同一张图片同时连接到两份视频草稿。它不调用模型，可用于验证整组撤销和重启后的可用性。

## 开发与投稿

1. 修改现有插件，或从 [画布扩展](plugins/shot-pair/) 和 [图片协议示例](examples/image-provider/plugin.json) 选择起点。示例供应商的型号仅供说明，`examples/` 中的文件不会上架。用 Agent 开发时可直接使用 [matrix-design-plugin Skill](.agents/skills/matrix-design-plugin/SKILL.md)。
2. 也可在桌面端选择「导出插件」，运行 `npm run unpack -- /path/to/plugin.share.matrix-plugin.json 0.1.0-preview.1`。第二个参数仅用于补齐分享包中缺失的最低版本，按实测结果填写。命令只创建新目录。扩展缺少样例时，先补齐 `tests/examples.json`。
3. 在仓库根目录运行 `npm run check`。命令会运行测试并重新生成 `dist/index.json` 和每个插件的分享包。构建只检查文件结构、版本、入口语法与样例基本形状，不会执行投稿代码。请在目标客户端导入分享包，核对权限、离线模拟及实际入口。
4. 提交源码与测试，在 PR 中说明新增能力、最低客户端版本、已验证的操作和权限变化。仅提交具备公开分发权的内容。去除凭据、用户数据、本机路径、私有文档和维护备份。

## 版本规则

| 字段 | 用途 |
| --- | --- |
| `packageId` | 插件的稳定身份，以 `custom.` 开头，全仓库唯一。升级时保持不变。 |
| `version` | 插件自己的三段数字版本。已发布的包内容变化时必须递增，包括随包发布的说明或样例。 |
| `minAppVersion` | 此插件支持的最低 Matrix Design 版本。由插件单向声明，安装或更新时由客户端核验。 |
| `contract`、`environment` | 插件宿主接口约定，当前为 `1` 和 `matrix.host/1`。 |
| `market-N` | 一批市场附件的发布标签，N 取 Actions 运行编号。与插件和客户端版本独立。 |

客户端按数字比较基础版本及预览序号。同一基础版本中，`0.1.0-preview.2` 低于 `0.1.0-preview.10`，两者都低于正式版 `0.1.0`。只有插件新增的能力确实需要更高客户端版本时才提高最低版本，无须随每次客户端升级修改所有插件。

## 发布

- PR 与主分支推送只触发 [校验](.github/workflows/market.yml)。维护者审核多个改动后，在 GitHub Actions 中选择「插件市场 → Run workflow → main」统一发布。
- 发布任务会读取最近正式版的索引，对比同标识插件的类型、版本和包摘要，拒绝降级及同版本替换。首次发布无需历史索引。要本地预演差异检查，可将上次发布的索引放在构建目录外，运行 `MARKET_TAG=market-2 npm run build -- /path/to/previous-index.json`。
- 任务从同一个提交生成一份完整的 `index.json` 和每个插件独立的 `<packageId>.matrix-plugin.json`，一起附加到一条正式 Release。发布依赖仓库自带的工作流令牌。无需单独上传 CDN。不要在这个仓库发布其他产品的 Latest Release。
- 安装端读取 `releases/latest/download/index.json`，再根据其中的 `tag` 固定下载 `releases/download/<tag>/<packageId>.matrix-plugin.json`，校验附件 SHA-256、归档摘要、插件身份和声明。更新失败时保留已生效的版本。已发布的包若需修复，恢复正确源码、递增插件版本并重新发布。
- 如同时维护同级 Matrix Design 源码，可在主仓库执行 `node --import ./tooling/canvas/renderer.mjs tooling/extensions/verify-market.mjs`，在临时工作区逐个检查安装、模拟和分享导出。发布前还可在主仓库执行 `pnpm build && node tooling/extensions/market-desktop.cjs`，从本地附件完成桌面安装、重开、创建双镜头和撤销。
