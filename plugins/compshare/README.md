# 优云智算

默认网关 https://cp.compshare.cn。使用视频工作台 MiniMax H3 模块 Bearer 凭据，由宿主管理。新任务使用新幂等键，同次超时按原模型和参数复用原键。

## MiniMax H3 单帧用法
对 MiniMax-H3 或 V2 兼容别名 minimax-h3-lite，只用一张图时选择「图生视频」，在「图片用作」选择首帧（默认）或尾帧；请求只发送所选角色，不复制图片。提示词可省略。「首尾帧」支持仅首帧、仅尾帧和首尾双帧，角色在素材设置中选择，脚本读取明确的角色或首尾帧槽位，不按素材下标猜测；若两者冲突，或首尾帧槽收到标为参考素材的文件，则拒绝。离线验收样例：`[start]` → `[first_frame]`；`[end]` → `[last_frame]`；`[end,start]` → `[last_frame,first_frame]`，素材保持原下标 0、1；两个 `start` 应拒绝。已有「图生视频」入口保留。两个入口均使用宿主内置的图片素材入口；「首尾帧」用 `frameSets` 声明可选组合，不再额外注册参考素材槽。画布的宽高比枚举仅支持固定比例，默认 16:9；供应商的 `adaptive` 不直接列入画布比例枚举。独立 `/video/v1` Lite 未接入。Skill（`/minimax/v2/skills`）管理、选择器及其它资源扩展不在本次单帧修改范围。

仅尾帧的 `content` 样例：`[{"type":"image_url","role":"last_frame","image_url":{"url":"https://example.com/last-frame.png"}}]`。素材由宿主内联。创建读取 `task_id`，轮询成功读取 `task.content.url`，失败或审核拦截检查平台 `task.error.message`。测试使用模拟成片地址，不实测鉴权、生成、下载或计费。

## 参考音色
将上游的一份已获授权的音频文件连接至「参考音色」。宿主签名上传、PUT、登记并读取 asset.asset_id，不需要手填 ID。连线优先，不写入共享音色库。IndexTTS 2.5 / IndexTTS2 接受 0.5–30 秒、最多 15 MiB 的 WAV、MP3、FLAC、OGG、M4A；请求使用 voice:{source:'asset',asset_id:'example-asset'}。2.5 支持中英日西阿，2 支持中英；正文最多 2000 Unicode 字符，按其中字母和十进制数字计费。语速 0.5–2；自动情绪默认开启，手动描述最多 200 字；情绪强度 0–1。无连线需选库音色；连接参考录音后隐藏并省略库音色。接口兼容语速 0，按 1 处理；画布仍提供 0.5–2。结果为 WAV。Seed Audio 1.5 接受 2–30 秒、最多 15 MB 的 WAV 或 MP3；申请及登记均带 purpose:seed_media；内容元素示例 {type:'audio_url',role:'reference_audio',audio_url:{url:'asset://example-asset'}}。有参考时若缺少 @音频1 则补到台词开头；完整台词最多 10000 字符。无连线可选音色或纯文本。输出 WAV / MP3，采样率 8000/16000/24000/32000/44100/48000 Hz，最长 6 分钟。提交回执中的 `point_cost` 为预占金额，最终消费以任务结算为准；`billable_characters: null` 不应用 IndexTTS 的字符计价公式。不传旧版 `text` 或 `voice`。

三个配音型号都将输入框正文放在开头，再按上游文本在 `inputs` 中的顺序逐行合并 `role: context` 的 `text`，跳过纯空白片段。输入框为空时可只用上游文本；长度限制检查合并后的台词（Seed 包括自动添加的音色标记）。上游文本不占参考音频名额，也不会被上传。参考音色由音频类型或宿主 `speaker` 素材槽识别；如果槽位明示为图片或视频，脚本会报错，而不是默默回退到库音色。参考音频最多一份，位于任意位置都用原始 `inputs` 下标引用。例如 `inputs` 是「文本、音频、文本」时只引用下标 `1`，两段文本仍按原顺序拼接。

轮询 queued/generating，成功使用 Index 的 task.output_url 或 Seed 的 task.outputs 内首个支持的音频。失败优先显示任务的 error_message；无消息但有错误码时显示错误码。失败或取消释放预占积分。连线不自动创建/删除共享音色，也不主动删除已上传素材；留存按平台规则，只有 Index 已登记且从未使用的素材明确默认保留 7 天。当前无异步终态清理钩子。

## 共享音色库
GET /audio/v1/voices?kind=preset 或 kind=custom 读取 items。自定义音色可手动上传已授权录音并输入 1–64 字名称；POST /audio/v1/voices 使用幂等键并传 asset_id、name，读取 voice.voice_id。DELETE /audio/v1/voices/{voice_id} 以 deleted:true 确认；仅自定义可删，影响同组织成员，有活动引用时等待终态。轮询超时不等于失败。不支持批量删除、试听或重命名。依据：文档 6 第 2 页、文档 7、文档 8。

## 既有图片与视频
图片每批一张 PNG；不连参考图即文生图，也可按连接顺序上传 1–10 张 JPG/JPEG、PNG、WebP，每张最多 30 MiB；登记取 reference.asset_id。登记后的参考图进入组织共享素材库，长期保留并占用共享存储；插件不自动删除。请求验收样例：0 张不传 reference_images；1 张引用下标 0；10 张按下标 0–9 传 asset_id；11 张拒绝。Qwen 1K/2K，H3 Image 1K/2K/4K，Seedream 1K/1.5K/2K 默认 2K。脚本按所选型号检查宽高比和分辨率：例如 Qwen 不接受 4K，H3 Image 支持 21:9 和 4K，Seedream 支持 1.5K；实际档位是否开放由服务端决定。按档位基础积分加每张参考图积分。提示词非空且最多 7000 个 Unicode 码点，默认优化。若宿主提供 `role: context` 的上游文本，按顺序与输入框提示词合并；文本不占参考图名额。例如 `inputs` 为「文本、图片、文本」时，仅登记并引用下标 `1` 的图片；只有上游文本时不发送 `reference_images`。成功取 task.output_url。无蒙版。样例 {model:'Qwen-Image-2.1',prompt:'水彩湖面',aspect_ratio:'1:1',resolution:'1K',optimize_prompt:true}。

H3 V2 文生、首尾帧、全能参考；minimax-h3-lite 是兼容别名。输入框提示词与上游文本按顺序用换行合并，合计最多 15000 个 Unicode 码点。文生视频需要非空文本，可只连接上游文本；首尾帧和全能参考可留空。文本不占素材名额；例如输入依次为上游文本、尾帧、首帧时，成片请求包含合并文本和 `last_frame`、`first_frame`，素材仍引用原始下标 1、2。首帧、尾帧各一张，可单独用，不与参考混用。全能参考 1–12 项，图片最多 9 张，视频和音频各最多 3 段；可只用音频。`<Picture 1>`、`<Video 1>`、`<Audio 1>` 分别按同类素材顺序编号。例如只连一段参考音频时，可写「旅人沿海岸缓步前行，参考 <Audio 1> 的海浪与风声，无对白」。图片宽高 256–5760、比例 0.4–2.5、最多 30 MiB；视频 50 MiB、音频 15 MiB，单段 2–15.08 秒且同类累计至多 15.08 秒。Data URL 请求体上限 72 MiB。脚本在宿主提供图片元数据时检查尺寸、比例和大小；视频、音频时长及内联请求体总大小仍由服务端校验。输出 4–30 整秒、六种固定画幅；插件拒绝不在表单内的分辨率，避免服务静默回退到 768P。480P/768P/1080P/2K/4K 每输出秒 5/10/19/20/22 积分；参考视频时长合计向上取整，480P 每秒 5，其余 10；图和音频不加价。提示词优化默认开启，每项另 5 积分。超分失败可能交付 768P。样例 {model:'MiniMax-H3',duration:5,use_context_ir:true,content:[{type:'text',text:'纸船漂过池塘'}]}；成功取 task.content.url。未接入 Skill、回调、取消、报价或通用视频 API。

HTTP 401 检查凭据类型，400 检查参数，502 为网关或下游异常；HTTP 200 且 RetCode 非零亦失败。成功但无链接视为异常。未实测真实鉴权、上传、生成、下载、留存、报价、计费或音色管理。
