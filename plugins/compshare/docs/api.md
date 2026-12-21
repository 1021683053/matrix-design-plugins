# 优云智算接口

依据 [清单](../plugin.json)、[请求与回执转换](../index.js) 和 [脱敏样例](../tests/examples.json) 整理。默认服务为 https://cp.compshare.cn 。宿主按 Bearer 方式注入凭据。同一任务超时重试沿用幂等键，新任务使用新键。

提交入口使用 `sdk.http.request({ body })`，按清单路由发送 POST。素材占位符由宿主在发送前替换。

| 功能 | 提交和查询 | 素材与结果 |
| --- | --- | --- |
| 图片 | `/image/v1/tasks` | 经 `/image/v1/upload_urls` 和 `/image/v1/assets` 登记参考图，读取 `reference.asset_id`。输出 PNG。 |
| 视频 | `/minimax/v2/video_generation` 和 `/minimax/v2/query/video_generation` | 素材内联，首尾帧分别标为 `first_frame` 和 `last_frame`。成功后读取 `task.content.url`，输出 MP4。 |
| 配音 | `/audio/v1/speech/jobs` | 经 `/audio/v1/upload_urls` 和 `/audio/v1/assets` 登记音频，读取 `asset.asset_id`。豆包从 `task.outputs` 选择可下载的 WAV 或 MP3。 |

提交读取 `task_id`。轮询视频用 `task.id`，图片和音频用 `task.task_id`。各类任务的等待状态不同，按入口脚本判断。非零 `RetCode`、顶层错误、缺少必要标识或未知状态都不能当作成功。遇到 `failed`、`blocked` 或 `cancelled` 终止轮询。

调整路由时按主路由、附加路由的顺序同步更新样例。真实鉴权、上传、生成及费用需另行核实。

## 接口原文

以下链接供维护时核对接口。通用视频生成文档用于区分协议，当前 H3 路由使用视频任务接口。

- [MiniMax H3 视频任务](https://www.compshare.cn/docs/minimax-h3/api/minimax-h3-video-api)
- [通用视频生成](https://www.compshare.cn/docs/minimax-h3/api/video-generation-api)
- [Qwen-Image 图片生成](https://www.compshare.cn/docs/minimax-h3/api/qwen-image-api)
- [MiniMax-H3-Image 图片生成](https://www.compshare.cn/docs/minimax-h3/api/minimax-h3-image-api)
- [Seedream 5.5 图片生成](https://www.compshare.cn/docs/minimax-h3/api/seedream-image-api)
- [IndexTTS 2.5 文生语音](https://www.compshare.cn/docs/minimax-h3/api/text-to-speech-api)
- [IndexTTS2 文生语音](https://www.compshare.cn/docs/minimax-h3/api/indextts2-api)
- [Seed Audio 1.5 音频任务](https://www.compshare.cn/docs/minimax-h3/api/seed-audio-api)
