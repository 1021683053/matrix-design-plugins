# 扩展调用约定

此扩展只使用 Matrix Design 的画布能力和本地抠图工具。具体声明见 [入口](../index.ts)。

- 用 `extension.registerAction` 注册图片操作。同一动作支持两种入口时，按挂载点声明 `uses` 并按 `ctx.at` 分支。
- 顶部操作栏使用 `ctx.nodes.createNext` 从当前图片创建下游草稿。输入栏使用 `ctx.composer.insert`，不创建节点。
- 换景从 `ctx.node.asset` 读取图片，通过 `ctx.tools.run` 调用 `image-cutout`，指定 `via` 为 `local`。得到 `asset` 后才调用一次 `ctx.canvas.apply`，同批次引用使用 `person`、`scene`、`replace` 三个键。

离线样例可核对调用顺序。抠图质量取决于本机工具和素材，需用实际图片另行验证。
