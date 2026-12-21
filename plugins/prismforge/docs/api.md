# PrismForge 网关接口

根据 [路由清单](../plugin.json)、[入口实现](../index.js) 和 [离线样例](../tests/examples.json) 整理。地址相对于用户配置的网关，凭据由宿主按 Bearer 方式注入。避免在基础地址中重复拼接路由前缀。

提交入口使用 `sdk.http.request({ body })`，按清单路由发送 POST。素材占位符由宿主在发送前替换。

| 能力 | 任务路径 | 请求约定 |
| --- | --- | --- |
| 生图与局部重绘 | `/v1/models/qwen-image/images`、`/v1/models/minimax-h3-image/images` | 画幅用 `aspect_ratio`，参考图用 `reference_images`。局部重绘启用 `use_context_ir`。 |
| 多角度 | `/v1/models/qwen-image-edit-2511-angles/images` | `image_urls` 只含一张图。水平角和俯仰角以度传入，`zoom` 为景别百分数除以 10。非空文字写入 `additional_prompt`。 |
| H3 视频 | `/v1/models/h3/videos` | 在 `content` 中保留素材角色，分辨率和时长按能力声明校验。 |
| 数字人 | `/v1/models/longcat-video-avatar/videos`、`/v1/models/infinitetalk/videos` | InfiniteTalk 的 `mode` 区分 `single` 和 `multi`。 |
| 超分 | `/v1/models/relayvsr/upscale`、`/v1/models/seedvr2_7b/upscale` | 按素材类型使用 multipart 的 `image` 或 `video`。 |

提交回执应有 `task_id`。查询读取 `task.id` 和 `task.status`。排队或运行时继续轮询，成功时取 `task.content.url` 或 `task.content.path`，按操作返回 PNG 或 MP4。取消须核对任务编号、删除动作和取消状态。不能把缺少任务编号或输出地址的响应判为成功。

遇到 404 先核对网关地址、路由和部署模式。局部重绘出现 `missing_optimizer` 时需核对网关的改写模型配置。不自动重复提交。

## MiniMax-H3-Image 参数映射

| 参数 | 请求行为 |
| --- | --- |
| 画幅／分辨率 | 普通生图始终发送 `aspect_ratio`（仅 16:9、9:16、1:1、4:3、3:4、3:2、2:3）和 `resolution`（仅 1K、2K、4K），默认 1:1 和 1K。不提供自动模式或自定义值，不发送 `size`。局部重绘仍在已知原图尺寸时由脚本按原图比例计算 `size`，不接受手填尺寸。 |
| 负面提示词／种子 | 非空负面提示词发送为 `negative_prompt`（最多 7,000 字符）；种子输入框接受十进制整数文本，校验 0～4294967295 后以 JSON 数字发送 `seed`，留空不发送。 |
| 提示词改写 | 随网关配置时不发改写字段；关闭发送 `use_context_ir: false`，指定主模型发送 `use_context_ir: true`，指定辅助模型发送 `extensions.h3.use_auxiliary_optimizer: true` 并省略 `use_context_ir`。 |
| 参考图 | 无图时省略 `reference_images`；有图时按输入顺序映射为 `{ "url": … }` 数组，最多 16 张 PNG/JPEG/WebP，合计最多 36 MiB。局部重绘只发送合成参考图，并固定启用主改写。 |

纯文本生图的默认请求示例：`{"prompt":"画一只纸船","aspect_ratio":"1:1","resolution":"1K"}`。显式选择 3:2、2K，指定种子和负面提示词并关闭改写：`{"prompt":"画一只纸船","aspect_ratio":"3:2","resolution":"2K","negative_prompt":"水印","seed":0,"use_context_ir":false}`。

正文提到 `GET /v1/models/minimax-h3-image` 查询能力，但未列出完整比例枚举和响应结构；插件不调用此接口。七种画幅为插件白名单，不代表已在网关确认全部比例与档位组合。创建任务返回 HTTP 202，成功结果为 PNG。显式请求改写但缺少绑定时返回 `422 missing_optimizer`；改写输出无效可在 `task.error` 看到 `optimizer_failed`。未实测网关对各比例与档位组合或局部重绘计算尺寸的受理情况、模型效果和费率。

## MiniMax-H3 视频时长与改写

`duration` 为整秒，默认 5，`resolution` 默认 `768P`。`480P` 和 `768P` 在 SGLang v6 下支持 4～30 秒，`1080P` 为 4～15 秒；vLLM-Omni 各档均为 4～15 秒。插件对 480P/768P 开放长时滑杆，不查询引擎、不发送引擎专用参数。

| 改写选项 | 请求映射 |
| --- | --- |
| 随网关配置（默认） | 省略改写字段，由绑定和时长决定。 |
| 关闭 | `use_context_ir: false`。 |
| 启用改写 | `use_context_ir: true`；显式启用不强制选主模型。 |
| 辅助改写模型 | `extensions.h3.use_auxiliary_optimizer: true`，省略 `use_context_ir`。 |

示例：30 秒、768P 文生视频，显式选择辅助改写：`{"model":"MiniMax-H3","content":[{"type":"text","text":"固定镜头拍摄窗台上的纸船。"}],"duration":30,"resolution":"768P","ratio":"16:9","mute_audio":false,"extensions":{"h3":{"use_auxiliary_optimizer":true}}}`。显式改写未绑定对应模型时返回 `422 missing_optimizer`；引擎不接受参数组合时可能在查询的 `task.error.code` 返回 `unsupported_parameter`。真实网关的引擎、改写绑定和长时生成未实测。

## 接口原文

下列路径相对于本机连接的站点根目录。发布时只保留路径。部署内容可能不同，维护前按需核对对应页面。

- [MiniMax H3 视频](/docs/minimax-h3)
- [Qwen-Image 图片生成](/docs/qwen-image)
- [MiniMax-H3-Image 图片生成与局部重绘](/docs/minimax-h3-image)
- [LongCat 数字人](/docs/longcat-video-avatar)
- [InfiniteTalk 单人与多人](/docs/infinitetalk)
- [RelayVSR 视频超分](/docs/relayvsr)
- [SeedVR2 图片与视频超分](/docs/seedvr2_7b)
- [Qwen Image Edit 2511 多角度](/docs/qwen-image-edit-2511-angles)
