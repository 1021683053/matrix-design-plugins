# 影楼摄影的扩展接口

插件运行在 `matrix.host/1`，使用 Matrix Design 扩展 SDK、画布 SDK 和本机抠图工具。插件不直接请求外部 API，无需填写账号、密钥或服务地址。

## 接口原文

- [插件声明](../plugin.json)记录扩展标识、运行环境及最低客户端版本。
- [动作入口](../index.ts)包含全部动作编号、提示词、挂载点、权限和调用参数。
- [离线样例](../tests/examples.json)按 `actionId`、`at` 和 `kind` 区分入口，`expect` 记录实际调用顺序。

二次开发时，内置 Agent 可通过 `knowledge` 的 `topics` 查阅当前客户端的接口原文。查注册与示例用 `actions`，查上下文和方法签名用 `extension-sdk`，查批量建图与连线用 `canvas-sdk`，查抠图参数和工具回执用 `tools-sdk`。

## 入口与权限

用 `extension.registerAction` 注册 10 个动作，目标均为 `image`。顶部挂载点使用 `display: 'menu'` 和 `requires: ['asset']`。底部挂载点使用 `display: 'direct'`，不要求已有产物。宿主决定直达按钮数量，其余入口收在「扩展操作」中。

| 入口 | 适用动作 | 声明的权限 `uses` | 样例调用顺序 `expect` |
| --- | --- | --- | --- |
| `node.toolbar` | [九类修图](requirements.md) | `nodes.createNext` | `nodes.createNext` |
| `node.composer` | `portrait-retouch`、`face-shape`、`body-shape` | `composer.insert` | `composer.insert` |
| `node.toolbar` | `person-scene` | `tools.image-cutout`、`canvas.apply` | `tools.run` → `canvas.apply` |

双入口动作只注册一次。每个挂载点分别声明 `uses`，异步 `run(ctx)` 按 `ctx.at` 分支，并等待每个调用完成。

- 顶部调用 `ctx.nodes.createNext('current', { kind: 'image', title, draft: { prompt } })`。宿主把当前图片连到新草稿，返回新节点代号。草稿只预填修图提示词。
- 底部调用 `ctx.composer.insert(prompt)`，与顶部复用同一段文字。只插入当前输入栏，不替换整段提示词，不调用建图或生成方法。

## 人物换景的输入与返回值

1. 读取 `ctx.node.asset` 作为原图素材代号。没有素材时退出。`'current'` 用于引用当前节点，不能当作抠图素材。
2. 调用 `const person = await ctx.tools.run('image-cutout', { source: ctx.node.asset, via: 'local' })`。权限按具体工具声明，模拟记录的方法名为 `tools.run`。`via` 要求实际执行方式为本机，不会修改工具中心的选择。融合需要透明背景的人物图，使用前检查本机抠图的输出模式。
3. 仅取得 `person.asset` 后调用一次 `ctx.canvas.apply`。若抠图失败或没有返回素材，不提交建图操作，也不改用远程服务。

| 同批键 `key` | 节点名称 | 内容 | 上游 `from` |
| --- | --- | --- | --- |
| `person` | 人物抠图结果 | `asset: person.asset` | `['current']` |
| `scene` | 景色输入 | `draft: { prompt: '' }` | `[]` |
| `replace` | 人物换景草稿 | `draft: { prompt }`，第一张图为人物，第二张图为景色 | `['person', 'scene']` |

三个节点的 `kind` 都是 `image`。图像引用顺序由 `from` 决定。上述键只在本批次内有效，后续操作应使用回执中的 `nodes[key]`。整组建图可一次撤销。

离线模拟覆盖 13 个入口的调用顺序。真实抠图质量、发丝边缘及背景融合效果需要在本机用实际素材验证。
