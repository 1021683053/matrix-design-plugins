# PrismForge

在连接配置中填写自己的 PrismForge 网关地址和凭据。建议使用可信 HTTPS 服务。每批一任务、一结果，perCall=1 是宿主计量，网关费率未提供。不调用管理接口或自动重复提交。

## 画幅表单

MiniMax-H3-Image 普通生图使用整行原生画幅控件（`control: "ratio"`）选择固定宽高比，分辨率档位仍单独选择，不提供自定义尺寸。Qwen-Image-2.1 保留整行单选组，四项 H3 视频生成保留原生比例控件。实际画布渲染与窄屏换行未实测。

| 型号 | 画幅 | 分辨率与输入 |
| --- | --- | --- |
| Qwen-Image-2.1 | 1:1、4:3、3:4、3:2、2:3、16:9、9:16 | 1K/2K，纯文本或按顺序参考 1～10 张 |
| MiniMax-H3-Image | 16:9、9:16、1:1、4:3、3:4、3:2、2:3 | 1K/2K/4K，纯文本或按顺序参考 1～16 张 |
| MiniMax-H3 | 16:9、9:16、1:1、4:3、3:4、21:9 | 480P/768P 可选 4～30 秒；1080P 可选 4～15 秒 |
| LongCat / InfiniteTalk | 不列固定画幅；InfiniteTalk 默认按源素材比例映射 | 480p/720p |
| RelayVSR / SeedVR2-7B | 放大不是调整画幅，保持原有超分行为 | RelayVSR 视频；SeedVR2 图片和视频 |

图片画幅映射 `aspect_ratio`，网关根据档位计算像素，不使用其它模型的尺寸表。提示词 1～7,000 字符；参考图 PNG/JPEG/WebP、原始字节合计限 36 MiB。H3-Image 示例：`{"prompt":"把纸船放在窗台上","aspect_ratio":"3:2","resolution":"2K","reference_images":[{"url":"https://example.com/boat.png"}]}`；本地文件实际由宿主内联。输出 PNG。不声明全景接口。

## MiniMax-H3-Image 生图参数

「输出尺寸」用于选择固定画幅和分辨率档位；「高级参数」用于设置负面词、种子和改写方式。

- 普通生图始终发送 `aspect_ratio` 和 `resolution`，默认 1:1 和 1K。不提供自动模式、自定义像素或自定义分辨率。上表七种画幅是插件允许的选项；各比例与档位的组合尚未在真实网关验证。
- 负面提示词可留空，最多 7,000 字符；种子可留空随机生成，也可指定 0～4294967295 的整数。普通生图的改写可随网关配置、关闭、指定主改写模型或切换到辅助改写。指定主改写需要网关已绑定相应模型；使用参考图时，改写模型还须支持图像输入。
- 参考图可按上传顺序用 `<Picture 1>`、`<Picture 2>` 等标记引用。局部重绘也支持负面提示词和种子，并继续固定使用主改写模型来处理选区。

## 图片多角度工具

`Qwen-Image-Edit-2511-Angles` 仅挂载 `image.angle`，不加入普通生图、编辑或其他工具。每任务一张 PNG。输入一张 PNG、JPEG 或 WebP 原图（最多 36 MiB），水平 0°～360°（默认 0°）、俯仰 −30°～90°（默认 0°）、景别 0%～100%（默认 50%，发送给网关时除以 10）。可选补充描述最多 7,000 字符，留空不发送；鱼眼和倾斜是工具提供的补充文字，不是独立 API 参数。

例如纸船原图、水平 44.6°、俯仰 28.7°、景别 62.5%，网关请求为 `{"image_urls":["https://example.com/boat.png"],"horizontal_angle":44.6,"vertical_angle":28.7,"zoom":6.25,"additional_prompt":"保持纸船的红色与纸张质感"}`。本地素材由宿主内联。网关会就近匹配标准机位，同档内调整可能无差异，75°～90° 不保证严格正投影。暂不暴露手动画幅、尺寸、种子或重绘强度，使用网关默认行为。本项网关费率未提供；取消端点已确认，成功回执离线沿用同网关格式，尚未实测。

## H3 视频

文生、图生、关键帧、全参考均可选固定画幅。自适应不是宿主的标准画幅选项；旧图生或关键帧请求未提供画幅时仍回退到 `adaptive`。关键帧支持单首、单尾、双帧，在素材上标记角色，不按数组顺序推断；普通图生仍接收一张起始图。显式画幅下网关可能居中裁剪关键帧。单尾示例：`{"content":[{"type":"image_url","role":"last_frame","image_url":{"url":"https://example.com/end.png"}}],"ratio":"9:16","resolution":"768P","duration":5}`。

全参考 12 项，图片/视频/音频分别最多 9/3/3，单文件 30/50/15 MiB。素材总量和编码 JSON 各限 72 MiB；图边长 256～5760、宽高比 0.4～2.5。提示词最多 20,000 字符，按同类素材顺序引用 `<Picture 1>`、`<Video 1>`、`<Audio 1>`。关键帧不得混用全参考；输出 MP4。LoRA、Skill 及引擎高级参数未加入。

- **时长**：四种操作均按分辨率联动；网关没有 720P 档，对应档位是 768P。480P 和 768P 可选 4～30 整秒（16～30 秒要求 SGLang v6）；1080P 和 vLLM-Omni 最长 15 秒。默认 768P、5 秒，插件不自动探测部署引擎。
- **提示词改写**：可随网关配置（默认）、关闭、显式启用或选用辅助改写模型。SGLang v6 默认在 15 秒及以内用主改写模型，16～30 秒用辅助模型。显式启用需要网关绑定对应模型；带文字和图片时，改写模型须支持图像输入。出现 `422 missing_optimizer` 时，检查绑定或在本次生成中关闭改写。

## H3-Image 局部重绘

输入一张原图，在画布上绘制独立遮罩。例如圈选杯柄并输入「把杯柄改成深蓝色」。宿主合成红色覆盖图，只发合成图作为 `<Picture 1>`，并启用 `use_context_ir: true`。网关须已有支持图像输入的主改写模型；`422 missing_optimizer` 表示未绑定，改写失败查看 `optimizer_failed`。合成限 24 MiB，含追加说明的提示词限 7,000 字符。已知原尺寸时按原比例计算 `size:[高,宽]`，长边 1024/2048/4096（如 2K 横图 `[1152,2048]`）；未知则省略尺寸。不是原生遮罩，不保证选区外逐像素不变；实际选区遵循与计算尺寸接受度未实测。

## 数字人及超分

LongCat 接收一张人物图与一条音轨。InfiniteTalk 在模型列表中分成 `InfiniteTalk-Single`（单人对话）和 `InfiniteTalk-Multi`（多人对话）。两者共用 `/v1/models/infinitetalk/videos`，均接收一张参考图或一段参考视频，输出 480p（默认）或 720p MP4。旧草稿若引用原 `InfiniteTalk`，请重新选择对应型号。404 也可能表示所选模式尚未在网关启用，插件不会修改部署配置。

- 单人固定发送 `mode: "single"`，仅一条驱动音轨，不提供遮罩。示例：`{"mode":"single","prompt":"人物面对镜头自然说话。","source":{"type":"video","url":"https://example.com/clip.mp4"},"participants":[{"audio_url":"https://example.com/speech.wav"}],"resolution":"480p"}`。
- 多人固定发送 `mode: "multi"`，接收 2～8 条人物音轨（8 是插件上限）。两人可都留空使用默认左、右分区，或都画；三人及以上每人必画。遮罩按音轨原始下标配对。沿用网关默认的同一时间轴（`para`），不提供 `add` 切换。

图片和遮罩支持 PNG/JPEG/WebP，单张限 30 MiB；音频支持 WAV/MP3，单条限 15 MiB；JSON 源视频限 50 MiB，请求体限 72 MiB。未接入大视频表单或上游直连。

超分用 Multipart `image` 或 `video`，视频表单 500 MiB、SeedVR2 图片 36 MiB。SeedVR2 图片保留 `scale`（如 `2`）及正数检查；视频超分沿用默认 2 倍，RelayVSR 的 4 倍和 SeedVR2 视频倍率控件未开放。SeedVR2 默认按原比例和面积上限处理，图片 4096×4096、视频 1080×1920；未发送 `size` 或 `match_target_size`。极值及小数精度未实测。

## 任务及排错

POST 返回 `task_id`；`queued`/`running` 继续轮询，`succeeded` 用原始 `task.content.url`，缺失时用已确认的同源 `path`，`failed`/`cancelled` 停止。所有型号均按文档声明 `DELETE` 任务查询地址（带原 `task_id`），不使用 `force=true`。H3 的普通取消仅适用于排队任务；Qwen 和 RelayVSR 文档允许取消排队中或运行中的任务。三者的取消成功回执均为 `task_id`、`action: "delete"`、`status: "cancelled"`。H3-Image、LongCat、InfiniteTalk 和 SeedVR2 文档确认了取消端点，但未列出成功回执或可取消阶段；离线样例暂用同一网关的回执格式，未知回执不标记为取消成功。401 核对授权；404 检查模型和任务；409 当前不可取消；410 文件过期；413/415 检查大小和格式；422 检查字段、角色及优化器绑定；502/504 为远程读取失败或超时。受理后查看 `task.error`（例如 `optimizer_failed`、`unsupported_parameter`、`deadline_exceeded`、`upstream_oom`）。离线回执见 `tests/examples.json`。真实连接、鉴权、推理、下载及账单均未实测。
