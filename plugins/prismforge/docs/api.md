# PrismForge 网关接口

根据 [路由清单](../plugin.json)、[入口实现](../index.js) 和 [离线样例](../tests/examples.json) 整理。地址相对于用户配置的网关，凭据由宿主按 Bearer 方式注入。避免在基础地址中重复拼接路由前缀。

| 能力 | 任务路径 | 请求约定 |
| --- | --- | --- |
| 生图与局部重绘 | `/v1/models/qwen-image/images`、`/v1/models/minimax-h3-image/images` | 画幅用 `aspect_ratio`，参考图用 `reference_images`。局部重绘启用 `use_context_ir`。 |
| 多角度 | `/v1/models/qwen-image-edit-2511-angles/images` | `image_urls` 只含一张图。水平角和俯仰角以度传入，`zoom` 为景别百分数除以 10。非空文字写入 `additional_prompt`。 |
| H3 视频 | `/v1/models/h3/videos` | 在 `content` 中保留素材角色，分辨率和时长按能力声明校验。 |
| 数字人 | `/v1/models/longcat-video-avatar/videos`、`/v1/models/infinitetalk/videos` | InfiniteTalk 的 `mode` 区分 `single` 和 `multi`。 |
| 超分 | `/v1/models/relayvsr/upscale`、`/v1/models/seedvr2_7b/upscale` | 按素材类型使用 multipart 的 `image` 或 `video`。 |

提交回执应有 `task_id`。查询读取 `task.id` 和 `task.status`。排队或运行时继续轮询，成功时取 `task.content.url` 或 `task.content.path`，按操作返回 PNG 或 MP4。取消须核对任务编号、删除动作和取消状态。不能把缺少任务编号或输出地址的响应判为成功。

遇到 404 先核对网关地址、路由和部署模式。局部重绘出现 `missing_optimizer` 时需核对网关的改写模型配置。不自动重复提交。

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
