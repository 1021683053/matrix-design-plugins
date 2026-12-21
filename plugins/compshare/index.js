/** 识别两种视频型号。 */
const video = (id) => id === 'MiniMax-H3' || id === 'minimax-h3-lite';
/** 识别两代语音合成型号。 */
const index = (id) => id === 'indextts2' || id === 'indextts2.5';
/** 判断是否使用豆包语音协议。 */
const seed = (id) => id === 'doubao-seed-audio-1-5-261128';
const imageRatios = ['1:1', '4:3', '3:4', '3:2', '2:3', '16:9', '9:16'];
const imageSpecs = new Map([
  ['Qwen-Image-2.1', { ratios: imageRatios, resolutions: ['1K', '2K'] }],
  [
    'MiniMax-H3-Image',
    { ratios: [...imageRatios, '21:9', '5:4', '4:5'], resolutions: ['1K', '2K', '4K'] },
  ],
  ['doubao-seedream-5-5-261028', { ratios: imageRatios, resolutions: ['1K', '1.5K', '2K'] }],
]);
/** 校验必填文本。 */
function str(value, message) {
  if (typeof value !== 'string' || !value.trim()) throw Error(message);
  return value;
}
/** 从素材元数据判断输入类型。 */
function kind(item) {
  const raw = [item?.mime, item?.mimeType, item?.contentType, item?.type, item?.kind];
  for (const k of raw)
    if (typeof k === 'string' && /^(image|video|audio)(?:$|[/_])/.test(k))
      return k.split(/[/_]/)[0];
  return '';
}
/** 按原始素材下标和角色生成引用。 */
function medium(i, sdk, role, type) {
  if (type === 'image') {
    const info = sdk.image?.info(i);
    if (info) {
      const { width, height, size } = info;
      if (
        width < 256 ||
        width > 5760 ||
        height < 256 ||
        height > 5760 ||
        width / height < 0.4 ||
        width / height > 2.5
      )
        throw Error('视频素材图片宽高各须为 256 至 5760 像素，宽高比须为 0.4 至 2.5');
      if (size < 1 || size > 31457280) throw Error('视频素材图片须非空且不超过 30 MiB');
    }
  }
  const key = type + '_url';
  return { type: key, role, [key]: { url: sdk.upload(i) } };
}
/** 统一首帧和尾帧的角色标记。 */
function frameRole(value) {
  if (['start', 'first_frame', 'firstFrame', 'first'].includes(value)) return 'first_frame';
  if (['end', 'last_frame', 'lastFrame', 'last'].includes(value)) return 'last_frame';
}
/** 按视频操作组合文本、关键帧和参考素材。 */
function videoContent(input, allInputs, sdk) {
  const op = input.operationId;
  const lines = [input.body.prompt];
  const items = [];
  const indices = [];
  for (let i = 0; i < allInputs.length; i++) {
    const item = allInputs[i];
    if (item?.role === 'context') lines.push(item.text);
    else {
      items.push(item);
      indices.push(i);
    }
  }
  const prompt = lines.filter((line) => typeof line === 'string' && line.trim()).join('\n');
  if (Array.from(prompt).length > 15000)
    throw Error('视频提示词最多 15000 个 Unicode 码点（含上游文本）');
  const content = prompt.trim() ? [{ type: 'text', text: prompt }] : [];
  if (op === 'video.generate') {
    if (items.length) throw Error('文生视频仅接受文本');
    if (!content.length) throw Error('文生视频需要非空提示词');
  } else if (op === 'video.imageToVideo') {
    if (items.length !== 1 || (kind(items[0]) && kind(items[0]) !== 'image'))
      throw Error('请连接一张图片');
    if (/^reference(?:_|$)/.test(items[0]?.role ?? '') || items[0]?.slot === 'references')
      throw Error('首尾帧不能与参考素材混用');
    const role = input.body.frame_role ?? 'first_frame';
    if (!['first_frame', 'last_frame'].includes(role)) throw Error('请选择首帧或尾帧');
    content.push(medium(indices[0], sdk, role, 'image'));
  } else if (op === 'video.keyframes') {
    if (items.length < 1 || items.length > 2) throw Error('请选择一张首帧、尾帧或两张首尾帧');
    const roles = items.map((item) => {
      const type = kind(item);
      if (type && type !== 'image') throw Error('首尾帧仅接受图片');
      if (/^reference(?:_|$)/.test(item?.role ?? '') || item?.slot === 'references')
        throw Error('首尾帧不能与参考素材混用');
      const role = frameRole(item?.role);
      const slot = frameRole(item?.slot);
      if (role && slot && role !== slot) throw Error('首尾帧角色与素材槽不一致');
      if (role || slot) return role || slot;
      throw Error('请在素材设置中明确选择首帧或尾帧');
    });
    if (new Set(roles).size !== roles.length) throw Error('首帧、尾帧各最多一张');
    roles.forEach((role, i) => content.push(medium(indices[i], sdk, role, 'image')));
  } else if (op === 'video.reference') {
    if (items.length < 1 || items.length > 12) throw Error('请选择一至十二项参考素材');
    const counts = { image: 0, video: 0, audio: 0 };
    const types = items.map((item) => {
      const role = item?.role;
      if (frameRole(role) || frameRole(item?.slot)) throw Error('首尾帧不能作为参考素材混入');
      const roleType = /^reference_(image|video|audio)$/.exec(role || '')?.[1];
      const actual = kind(item);
      if (actual && roleType && roleType !== actual) throw Error('参考素材角色与类型不符');
      const type = actual || roleType;
      if (!type) throw Error('无法识别参考素材类型');
      if (++counts[type] > (type === 'image' ? 9 : 3))
        throw Error('参考图最多九张，参考视频和音频各最多三段');
      return type;
    });
    for (let i = 0; i < items.length; i++)
      content.push(medium(indices[i], sdk, 'reference_' + types[i], types[i]));
  } else throw Error('不支持的视频操作');
  return content;
}
/** 读取用户选择的音色标识。 */
function selectedVoice(value) {
  if (value == null || value === '') return undefined;
  const match = typeof value === 'string' && /^(preset|custom):(.+)$/.exec(value);
  if (!match || !match[2].trim()) throw Error('请从音色库重新选择音色');
  return { source: match[1], voice_id: match[2] };
}
/** 按型号组织配音参数和参考音频。 */
function speech(model, b, items, sdk) {
  const isSeed = seed(model);
  const lines = [isSeed ? b.prompt : (b.text ?? b.prompt)];
  let audio = -1;
  // 上传占位符引用过滤前的原始输入下标。
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item?.role === 'context') {
      lines.push(item.text);
      continue;
    }
    const type = kind(item);
    // 语音只有一个媒体槽位，宿主未提供类型时按槽位标识判断。
    if (type !== 'audio' && !(item?.slot === 'speaker' && !type))
      throw Error('参考音色槽只接受音频文件');
    if (audio >= 0) throw Error('参考音色只接受一份音频文件');
    audio = i;
  }
  const dialogue = lines.filter((line) => typeof line === 'string' && line.trim()).join('\n');
  const voice = audio < 0 ? selectedVoice(b.speaker) : undefined;
  if (isSeed) {
    const lines = str(dialogue, '请输入完整台词');
    const text =
      (audio >= 0 || voice) && !/@音频1(?![0-9])/u.test(lines) ? '@音频1 说：' + lines : lines;
    if (Array.from(text).length > 10000) throw Error('Seed 提示词（含音色标记）最多 10000 字符');
    const output_format = b.output_format ?? 'wav';
    const sample_rate = Number(b.sample_rate ?? '44100');
    if (
      !['wav', 'mp3'].includes(output_format) ||
      ![8000, 16000, 24000, 32000, 44100, 48000].includes(sample_rate)
    )
      throw Error('不支持的音频格式或采样率');
    const content = [{ type: 'text', text }];
    if (audio >= 0 || voice) {
      const url = audio >= 0 ? sdk.asset(audio) : 'voice://' + voice.source + '/' + voice.voice_id;
      content.push({ type: 'audio_url', role: 'reference_audio', audio_url: { url } });
    }
    return sdk.request({
      matrixPayload: { model, content, output_format, audio_config: { sample_rate } },
    });
  }
  const text = str(dialogue, '请输入配音正文');
  if (Array.from(text).length > 2000 || !/[\p{L}\p{Nd}]/u.test(text))
    throw Error('正文最多 2000 字符，且至少包含一个字母或十进制数字');
  const language = b.language ?? 'ZH';
  if (!(model === 'indextts2' ? ['ZH', 'EN'] : ['ZH', 'EN', 'JA', 'ES', 'AR']).includes(language))
    throw Error('此型号不支持所选语言');
  const speed = b.speed == null || b.speed === 0 ? 1 : b.speed;
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 2) throw Error('语速须在 0.5 至 2.0 之间');
  const auto_emotion = b.auto_emotion !== false;
  const emotion_strength = b.emotion_strength ?? 0.8;
  if (!Number.isFinite(emotion_strength) || emotion_strength < 0 || emotion_strength > 1)
    throw Error('情绪强度须在 0 至 1 之间');
  if (audio < 0 && !voice) throw Error('请连接参考音频或从音色库选择音色');
  const payload = {
    model,
    text,
    language,
    speed,
    auto_emotion,
    emotion_strength,
    voice: audio >= 0 ? { source: 'asset', asset_id: sdk.upload(audio) } : voice,
  };
  if (!auto_emotion && typeof b.emotion_description === 'string' && b.emotion_description.trim()) {
    if (Array.from(b.emotion_description).length > 200) throw Error('情绪描述最多 200 字符');
    payload.emotion_description = b.emotion_description;
  }
  return sdk.request({ matrixPayload: payload });
}
/** 按模型及操作构造提交或查询请求。 */
export function request(input, sdk) {
  const b = input.body;
  const model = str(input.modelId, '缺少所选模型');
  const items = Array.isArray(b.inputs) ? b.inputs : [];
  if (index(model) || seed(model)) return speech(model, b, items, sdk);
  if (video(model)) {
    if (b.duration != null && (!Number.isInteger(b.duration) || b.duration < 4 || b.duration > 30))
      throw Error('视频时长须为 4 至 30 的整数秒');
    if (
      b.ratio != null &&
      !['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'].includes(b.ratio)
    )
      throw Error('不支持的 H3 视频宽高比');
    if (b.resolution != null && !['480P', '768P', '1080P', '2K', '4K'].includes(b.resolution))
      throw Error('不支持的 H3 视频分辨率，请选择 480P、768P、1080P、2K 或 4K');
    if (b.use_context_ir != null && typeof b.use_context_ir !== 'boolean')
      throw Error('提示词优化必须是布尔值');
    const matrixPayload = { model, content: videoContent(input, items, sdk) };
    for (const key of ['duration', 'resolution', 'ratio', 'use_context_ir'])
      if (b[key] != null) matrixPayload[key] = b[key];
    if (
      matrixPayload.ratio === 'adaptive' &&
      !matrixPayload.content.some((item) => item.type === 'image_url')
    ) {
      matrixPayload.ratio = '16:9';
    }
    return sdk.request({ matrixPayload });
  }
  const spec = imageSpecs.get(model);
  if (!spec || input.operationId !== 'image.generate') throw Error('不支持的图片模型或操作');
  if (b.aspect_ratio != null && !spec.ratios.includes(b.aspect_ratio))
    throw Error('所选图片模型不支持该宽高比');
  if (b.resolution != null && !spec.resolutions.includes(b.resolution))
    throw Error('所选图片模型不支持该分辨率');
  if (b.optimize_prompt != null && typeof b.optimize_prompt !== 'boolean')
    throw Error('提示词优化必须是布尔值');
  const lines = [b.prompt];
  const references = [];
  items.forEach((item, i) => {
    if (item?.role === 'context') lines.push(item.text);
    else references.push([item, i]);
  });
  // 没有上游正文时保留原提示词。
  const context = lines.slice(1).filter((line) => typeof line === 'string' && line.trim());
  const prompt = str(
    context.length
      ? [lines[0], ...context].filter((line) => typeof line === 'string' && line.trim()).join('\n')
      : b.prompt,
    '提示词不能为空',
  );
  if (Array.from(prompt).length > 7000)
    throw Error('图片提示词最多 7000 个 Unicode 码点（含上游文本）');
  if (references.length > 10) throw Error('最多十张参考图');
  const matrixPayload = { model, prompt };
  for (const key of ['aspect_ratio', 'resolution', 'optimize_prompt'])
    if (b[key] != null) matrixPayload[key] = b[key];
  if (references.length)
    matrixPayload.reference_images = references.map(([item, i]) => {
      const info = sdk.image?.info(i);
      const type = kind(item);
      if (type && type !== 'image') throw Error('参考槽只接受图片');
      if (info?.mime && !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime))
        throw Error('参考图须为 JPG、PNG 或 WebP');
      if (info && (info.size < 1 || info.size > 31457280))
        throw Error('参考图须非空且不超过 30 MiB');
      return { asset_id: sdk.upload(i) };
    });
  return sdk.request({ matrixPayload });
}
/** 解析服务回执并保留可用的结果地址。 */
export function response(input, sdk) {
  const b = input.body;
  const isVideo = video(input.modelId);
  const isAudio = index(input.modelId) || seed(input.modelId);
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw Error('CompShare 响应不是有效对象');
  if ((b.RetCode != null && Number(b.RetCode) !== 0) || b.error) {
    const detail = [b.error?.message, b.Message, b.error].find(
      (value) => typeof value === 'string' && value.trim(),
    );
    throw Error(detail ? 'CompShare 请求失败：' + detail.slice(0, 240) : 'CompShare 请求失败');
  }
  if (input.phase === 'upload')
    return {
      assetId: str(isAudio ? b.asset?.asset_id : b.reference?.asset_id, '登记响应缺少素材 ID'),
    };
  if (input.phase === 'submit') return sdk.poll(str(b.task_id, '创建响应缺少任务 ID'));
  const t = b.task;
  const task = str(isVideo ? t?.id : t?.task_id, '查询响应缺少任务 ID');
  if (t.status === 'succeeded') {
    if (seed(input.modelId)) {
      const o = Array.isArray(t.outputs)
        ? t.outputs.find(
            (o) =>
              o?.kind === 'audio' &&
              ['wav', 'mp3'].includes(o.format) &&
              typeof o.url === 'string' &&
              o.url.trim(),
          )
        : null;
      if (!o) throw Error('成功任务缺少可下载的 WAV 或 MP3 产物');
      return sdk.download(o.url, o.format === 'mp3' ? 'audio/mpeg' : 'audio/wav', task);
    }
    return sdk.download(
      str(isVideo ? t.content?.url : t.output_url, '成功任务缺少结果链接'),
      isAudio ? 'audio/wav' : isVideo ? 'video/mp4' : 'image/png',
      task,
    );
  }
  if (['failed', 'blocked', 'cancelled'].includes(t.status)) {
    const detail = isVideo ? t.error?.message : t.error_message;
    const code = isVideo ? t.error?.code : t.error_code;
    const message = [detail, code].find((value) => typeof value === 'string' && value.trim());
    return {
      task,
      status: 'failed',
      message: message ? message.slice(0, 240) : 'CompShare 任务终止：' + t.status,
    };
  }
  const waiting = isAudio
    ? ['queued', 'generating']
    : isVideo
      ? ['scheduled', 'moderating', 'queued', 'running']
      : ['moderating', 'prompt_queued', 'prompt_optimizing', 'queued', 'generating', 'uploading'];
  if (waiting.includes(t.status)) return sdk.poll(task);
  throw Error('未知任务状态');
}
