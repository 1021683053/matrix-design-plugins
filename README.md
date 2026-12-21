# Matrix Design 插件市场

独立维护社区插件。每个插件在 `plugins/` 下使用一个可读源码目录，市场按批次发布，客户端按需安装单个插件。仓库构建只需要 Node.js 24 和 npm，无需私有源码或额外依赖。

## 开始使用

在 Matrix Design 的「插件中心 → 插件市场」里搜索并安装。也可在 Release 中选择以 `.matrix-plugin.json` 结尾的附件，使用「导入插件」，检查内容和模拟结果后保存。GitHub 自动生成的源码 ZIP 不能直接导入。

## 可安装插件

| 插件 | 类型 | 用途 |
| --- | --- | --- |
| [优云智算](plugins/compshare/) | 媒体供应商 | 图片、视频、语音生成及音色管理。 |
| [PrismForge](plugins/prismforge/) | 媒体供应商 | 图片、多角度、视频、数字人和超分辨率。连接时填写自己的网关地址。 |
| [影楼摄影](plugins/studio-photography/) | 画布扩展 | 创建修图草稿，向输入栏插入提示词，调用本地抠图工具准备人物换景。 |

## 在客户端开发和更新

1. 在「插件中心」创建插件，或打开已安装的市场插件，使用「用 Agent 修改」。内置 Agent 可以读取当前客户端的 SDK、插件文件、文档和测试记录，提交前会做校验和离线模拟。核对候选后保存。使用真实账号试跑可能产生费用。
2. 在插件概览打开「版本管理」，设置版本和实际验证的最低客户端版本。更新时保留原 `packageId` 并递增版本。点击「导出插件」生成分享包。请勿提交私人维护备份。
3. 在本仓库按需选择一条解包命令，文件路径换成实际导出的包。

```sh
# 新插件首次入库时，可将客户端生成的标识改为 custom.photo-tools
npm run unpack -- ~/Downloads/my-plugin.share.matrix-plugin.json --id photo-tools

# 保留原标识或更新已有插件时，省略 --id
npm run unpack -- ~/Downloads/custom.photo-tools.share.matrix-plugin.json
```

`--id` 接受短名或完整标识，例如 `photo-tools` 和 `custom.photo-tools` 等效。短名以小写字母开头，可用小写字母和数字，用点号或连字符分段，含 `custom.` 前缀总长最多 80 个字符。工具先校验原包，再将新标识写入 `plugins/photo-tools/plugin.json`。原文件保持不变。原标识已入库时不能换名，也不能通过换名覆盖其他插件。

解包后检查改动并构建安装包。

```sh
npm run check
git status --short
git diff -- plugins/
```

**换过标识后，请导入构建生成的 `dist/custom.photo-tools.matrix-plugin.json`，或从市场安装它，再用这个插件继续开发。** 原客户端插件仍保留旧标识。下次从新插件导出并省略 `--id`，工具会按 `packageId` 更新原目录，保留可读目录名。

内容相同会跳过写入，版本降低、同版本改写、类型变化或校验失败会拒绝更新。更新会替换原目录，包含移除新包中没有的文件。使用前先保存目录中手工编辑的内容。旧分享包缺少版本下限时，可在文件名后追加已验证的最低版本，例如 `0.1.0-preview.1`。

4. 检查新增文件、源码、测试样例、网关地址和权限。只提交有权公开分发的内容，移除密钥、个人网关、本机路径、私人说明和真实任务数据。运行检查只会校验文件结构、版本、入口语法与样例基本形状，实际行为请在客户端验证。
5. 将源码提交并推送至主分支，可累计多个插件后统一发布。发布后在 Matrix Design 联网刷新插件市场。内容与发布包一致时恢复后续更新资格。若发布前另行修改了仓库源码，可先导出本地修改，再点「恢复市场版本」。

直接维护源码时，可参考 [matrix-design-plugin Skill](.agents/skills/matrix-design-plugin/SKILL.md) 和 [图片协议示例](examples/image-provider/plugin.json)。`examples/` 中的文件不会上架。

## 随包开发资料

每个插件的 `README.md` 面向使用者。二次开发时，内置 Agent 直接读取以下 Markdown 文件，手工修改也使用同一组文件。

| 文件 | 内容 | 长度上限 |
| --- | --- | --- |
| `docs/requirements.md` | 使用场景、功能范围、限制和验收条件 | 16,000 字符 |
| `docs/api.md` | 已核实的调用约定、脱敏请求与回执、失败处理和公开资料来源 | 24,000 字符 |

需求或接口有变化时同步更新相应文件。无需把资料再写进 `plugin.json`。两份文件都随分享包公开，解包会还原到原目录。提交前检查个人网关、会话原文、凭据、签名链接和真实请求数据。单独修改开发资料也要递增插件版本。组装后的插件声明总计不得超过 128 KiB。

在 `docs/api.md` 的 `## 接口原文` 下逐行登记可公开的文档链接。官方文档可用 `- [文档名](https://docs.example.org/image)`。用户自配站点用 `- [文档名](/docs/image)`，只保留文档路径。安装启用后，助手按编号查阅原文。相对路径由桌面端通过该插件唯一已启用的站点解析。PrismForge 的源码、示例和发布包均不得包含个人网关。

## 版本规则

| 字段 | 用途 |
| --- | --- |
| `packageId` | 插件的稳定身份，以 `custom.` 开头，全仓库唯一。升级时保持不变。 |
| `version` | 插件自己的三段数字版本。已发布的包内容变化时必须递增，包括随包发布的说明或样例。 |
| `minAppVersion` | 此插件支持的最低 Matrix Design 版本。由插件单向声明，安装或更新时由客户端核验。 |
| `contract`、`environment` | 插件宿主接口约定，当前为 `1` 和 `matrix.host/1`。 |
| `market.N` | 一批市场附件的发布标签，N 取 Actions 运行编号。与插件和客户端版本独立。 |

客户端按数字比较基础版本及预览序号。同一基础版本中，`0.1.0-preview.2` 低于 `0.1.0-preview.10`，两者都低于正式版 `0.1.0`。只有插件新增的能力确实需要更高客户端版本时才提高最低版本，无须随每次客户端升级修改所有插件。

## 发布

- 主分支推送只触发 [校验](.github/workflows/market.yml)。要正式发布时，在 GitHub Actions 中选择「插件市场 → Run workflow → main」统一发布。
- 发布任务会读取最近正式版的索引，对比同标识插件的类型、版本和包摘要，拒绝降级及同版本替换。首次发布无需历史索引。要本地预演差异检查，可将上次发布的索引放在构建目录外，运行 `MARKET_TAG=market.2 npm run build -- /path/to/previous-index.json`。
- 任务从同一个提交生成一份完整的 `index.json` 和每个插件独立的 `<packageId>.matrix-plugin.json`，一起附加到一条正式 Release。发布依赖仓库自带的工作流令牌。无需单独上传 CDN。不要在这个仓库发布其他产品的 Latest Release。
- 安装端读取 `releases/latest/download/index.json`，再根据其中的 `tag` 固定下载 `releases/download/<tag>/<packageId>.matrix-plugin.json`，校验附件 SHA-256、归档摘要、插件身份和声明。更新失败时保留已生效的版本。已发布的包若需修复，恢复正确源码、递增插件版本并重新发布。
- 如同时维护同级 Matrix Design 源码，可在主仓库执行 `node --import ./tooling/canvas/renderer.mjs tooling/extensions/verify-market.mjs`，在临时工作区逐个检查安装、模拟和分享导出。发布前还可在主仓库执行 `pnpm build && node tooling/extensions/market-desktop.cjs`，从本地附件完成桌面安装、版本修改、恢复、重开、创建人像精修草稿和撤销。发布后可用 `MATRIX_LIVE_RELEASE=1 node tooling/extensions/market-desktop.cjs` 验证实际下载。
