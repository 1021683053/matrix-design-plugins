const QWEN = ['1:1', '4:3', '3:4', '3:2', '2:3', '16:9', '9:16'];
const H3I = ['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3'];
const H3V = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'adaptive'];
/** 识别素材类型。 */
const media = (x) => x.kind ?? x.type ?? x.mime?.split('/')[0];
/** 校验选项并对缺省值应用默认值。 */
function pick(value, fallback, values, label) {
  const v = value ?? fallback;
  if (!values.includes(v)) throw Error(`${label}不受支持：${v}`);
  return v;
}
/** H3-Image 两种操作共用的可选参数。 */
function h3ImageOptions(b) {
  const fields = {};
  const negative = b.negative_prompt ?? b.negative;
  if (negative != null && negative !== '') {
    if (typeof negative !== 'string' || [...negative].length > 7000)
      throw Error('负面提示词最多 7,000 字符');
    if (negative.trim()) fields.negative_prompt = negative;
  }
  const rawSeed = b.seed ?? b['extra.seed'];
  const seedText = typeof rawSeed === 'string' ? rawSeed.trim() : rawSeed;
  if (seedText != null && seedText !== '') {
    const seed = typeof seedText === 'string' && /^\d{1,10}$/.test(seedText)
      ? Number(seedText) : seedText;
    if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295)
      throw Error('种子须为 0～4294967295 的整数');
    fields.seed = seed;
  }
  return fields;
}
/** 普通生图始终发送固定画幅和分辨率档位。 */
function h3ImageGenerate(b, a, p, sdk) {
  const v = {
    prompt: p,
    aspect_ratio: pick(b.aspect_ratio ?? b.ratio, '1:1', H3I, '画幅'),
    resolution: pick(b.resolution, '1K', ['1K', '2K', '4K'], '分辨率'),
    ...h3ImageOptions(b),
  };
  const optimizer = pick(b.optimizer ?? b['extra.optimizer'], 'default', ['default', 'off', 'primary', 'auxiliary'], '提示词改写');
  if (optimizer === 'off') v.use_context_ir = false;
  if (optimizer === 'primary') v.use_context_ir = true;
  if (optimizer === 'auxiliary') v.extensions = { h3: { use_auxiliary_optimizer: true } };
  let bytes = 0;
  if (a.length) v.reference_images = a.map((x, i) => {
    const info = sdk.image.info(i), mime = info?.mime ?? x.mime, size = info?.size ?? x.size;
    if (mime && !['image/png', 'image/jpeg', 'image/webp'].includes(mime))
      throw Error('参考图须为 PNG、JPEG 或 WebP');
    if (Number.isFinite(size) && size > 0) bytes += size;
    if (bytes > 36 * 1024 * 1024) throw Error('参考图总大小不得超过 36 MiB');
    return { url: sdk.upload(i) };
  });
  return v;
}
/** 合并原图和蒙版以提交局部重绘。 */
function h3ImageEdit(b, p, sdk) {
  const a = b.inputs ?? [];
  const i = a.findIndex((x) => x.role === 'original' && x.kind === 'image'),
    j = a.findIndex((x) => x.role === 'mask' && x.kind === 'image');
  if (a.length !== 2 || i < 0 || j < 0) throw Error('局部重绘需要一张原图和一张独立的画布遮罩');
  const prompt =
    '以 <Picture 1> 为底图，只重绘被红色（#FF0000）遮罩覆盖的选区。未被遮罩覆盖的区域保持原样，不要把覆盖色或遮罩边界画进结果。保持原图画幅，不裁切、不拉伸。\n重绘要求：' +
    p;
  if (!p || [...prompt].length > 7000)
    throw Error('请填写重绘要求，且完整提示词不得超过 7,000 字符');
  const resolution = pick(b.resolution, '1K', ['1K', '2K', '4K'], '分辨率'),
    info = sdk.image.info(i),
    image = a[i];
  const width = info?.width ?? image.width ?? image.metadata?.width,
    height = info?.height ?? image.height ?? image.metadata?.height;
  const sizing = { resolution };
  if ([width, height].every((edge) => Number.isSafeInteger(edge) && edge > 0)) {
    const longEdge = { '1K': 1024, '2K': 2048, '4K': 4096 }[resolution];
    sizing.size = [height, width].map((edge) =>
      Math.max(1, Math.round((edge / Math.max(width, height)) * longEdge)),
    );
  }
  return {
    prompt,
    ...sizing,
    ...h3ImageOptions(b),
    use_context_ir: true,
    reference_images: [{ url: sdk.image.compositeMask(i, j, { color: '#FF0000' }) }],
  };
}
/** 为数字人视频匹配音轨和人物蒙版。 */
function avatar(model, b, a, p, sdk) {
  const lc = model === 'LongCat-Video-Avatar-1.6';
  if (!p || [...p].length > 7000) throw Error('请填写 1～7,000 字的提示词');
  const resolution = pick(b.resolution, '480p', ['480p', '720p'], '数字人分辨率');
  const sourceKinds = lc ? ['image'] : ['image', 'video'],
    audioSlot = lc ? 'audio' : 'participants';
  let source = -1;
  const tracks = [],
    masks = new Map();
  // owner 是音轨的原始输入下标。
  a.forEach((x, i) => {
    const k = media(x);
    if (x.owner != null || k === 'mask' || x.slot === 'mask') {
      if (
        lc ||
        !Number.isInteger(x.owner) ||
        x.owner < 0 ||
        x.owner >= a.length ||
        masks.has(x.owner) ||
        (k != null && k !== 'mask' && k !== 'image')
      )
        throw Error('遮罩必须是绑定到唯一人物音轨的图片');
      masks.set(x.owner, i);
    } else if (x.slot === 'source' || (!x.slot && sourceKinds.includes(k))) {
      if (source !== -1 || !sourceKinds.includes(k))
        throw Error(lc ? '只可选择一张人物图' : '只可选择一张参考图或一段参考视频');
      source = i;
    } else if ((x.slot === audioSlot || !x.slot) && k === 'audio') tracks.push(i);
    else throw Error('素材类型与参考画面或人物音轨槽不匹配');
  });
  const n = tracks.length;
  if (source < 0 || !n) throw Error('请添加参考画面和驱动音轨');
  if (lc) {
    if (n !== 1) throw Error('LongCat 仅接收一张人物图和一条音轨');
    return {
      prompt: p,
      image_url: sdk.upload(source),
      audio_url: sdk.upload(tracks[0]),
      resolution,
    };
  }
  if (n > 8) throw Error('本插件最多支持 8 条人物音轨');
  if ([...masks.keys()].some((i) => !tracks.includes(i)))
    throw Error('遮罩必须对应当前任务中的人物音轨');
  if (n === 1 && masks.size) throw Error('单人模式不使用遮罩');
  if (n === 2 && masks.size === 1)
    throw Error('双人模式请同时绘制两张遮罩，或全部省略以使用默认左右分区');
  if (n >= 3 && masks.size !== n) throw Error('三人及以上须为每条音轨绘制一张遮罩');
  const participants = tracks.map((i) =>
    masks.has(i)
      ? { audio_url: sdk.upload(i), mask_url: sdk.upload(masks.get(i)) }
      : { audio_url: sdk.upload(i) },
  );
  return {
    prompt: p,
    mode: n === 1 ? 'single' : 'multi',
    source: { type: media(a[source]), url: sdk.upload(source) },
    participants,
    resolution,
  };
}
/** 组织关键帧与全参考模式的输入。 */
function h3Video(op, b, a, p, sdk) {
  const ref = op === 'video.reference',
    key = op === 'video.keyframes',
    single = op === 'video.imageToVideo',
    duration = b.duration ?? 5,
    resolution = pick(b.resolution, '768P', ['480P', '768P', '1080P'], '分辨率'),
    maxDuration = resolution === '1080P' ? 15 : 30;
  if (!Number.isInteger(duration) || duration < 4 || duration > maxDuration)
    throw Error(`H3 ${resolution} 时长须为 4～${maxDuration} 整秒`);
  const optimizer = pick(b.optimizer ?? b['extra.optimizer'], 'default', ['default', 'off', 'primary', 'auxiliary'], '提示词改写');
  const rewrite = {};
  if (optimizer === 'off') rewrite.use_context_ir = false;
  if (optimizer === 'primary') rewrite.use_context_ir = true;
  if (optimizer === 'auxiliary') rewrite.extensions = { h3: { use_auxiliary_optimizer: true } };
  const count = ref
    ? a.length >= 1 && a.length <= 12
    : key
      ? a.length === 1 || a.length === 2
      : single
        ? a.length === 1
        : op === 'video.generate' && a.length === 0;
  if (
    !count ||
    [...p].length > 20000 ||
    (!p && !a.length)
  )
    throw Error('H3 输入数量或提示词无效');
  const ratio = pick(b.ratio, key || single ? 'adaptive' : '16:9', H3V, '画幅');
  const counts = { image: 0, video: 0, audio: 0 },
    caps = { image: 9, video: 3, audio: 3 },
    seen = new Set();
  const content = p ? [{ type: 'text', text: p }] : [];
  a.forEach((x, i) => {
    const k = media(x) ?? (ref ? '' : 'image');
    if (
      !['image', 'video', 'audio'].includes(k) ||
      (!ref && k !== 'image') ||
      ++counts[k] > caps[k]
    )
      throw Error('H3 素材类型或数量无效');
    let role;
    if (ref) role = 'reference_' + k;
    else if (single) role = 'first_frame';
    else {
      if (!['start', 'end'].includes(x.role) || seen.has(x.role))
        throw Error('请为每张关键帧选择不重复的首帧或尾帧角色');
      seen.add(x.role);
      role = x.role === 'start' ? 'first_frame' : 'last_frame';
    }
    const type = k + '_url';
    content.push({ type, role, [type]: { url: sdk.upload(i) } });
  });
  return {
    model: 'MiniMax-H3',
    content,
    duration,
    resolution,
    ratio,
    mute_audio: (b.mute_audio ?? b.sound) === false,
    ...rewrite,
  };
}
const ANGLES = 'Qwen-Image-Edit-2511-Angles';
/** 映射机位和附加描述。 */
function imageAngle(b, a, sdk) {
  if (
    a.length !== 1 ||
    (media(a[0]) != null && media(a[0]) !== 'image') ||
    [a[0].role, a[0].slot].some((x) => x === 'mask')
  )
    throw Error('多角度工具需要一张原图');
  const info = sdk.image.info(0),
    image = a[0];
  const mime = info?.mime ?? image.mime;
  const size = info?.size ?? image.size;
  if (mime && !['image/png', 'image/jpeg', 'image/webp'].includes(mime))
    throw Error('多角度原图须为 PNG、JPEG 或 WebP');
  if (Number.isFinite(size) && size > 36 * 1024 * 1024) throw Error('多角度原图不得超过 36 MiB');
  /** 校验机位坐标范围。 */
  function axis(value, fallback, min, max, label) {
    const v = value ?? fallback;
    if (!Number.isFinite(v) || v < min || v > max)
      throw Error(`${label}须介于 ${min} 和 ${max} 之间`);
    return v;
  }
  const horizontal_angle = axis(b.horizontal_angle ?? b.azimuth, 0, 0, 360, '水平角度');
  const vertical_angle = axis(b.vertical_angle ?? b.elevation, 0, -30, 90, '俯仰角度');
  const zoom = axis(b.zoom, 50, 0, 100, '景别百分比') / 10;
  const prompt = String(b.additional_prompt ?? b.prompt ?? '').trim();
  if ([...prompt].length > 7000) throw Error('补充提示词不得超过 7,000 字符');
  return {
    image_urls: [sdk.upload(0)],
    horizontal_angle,
    vertical_angle,
    zoom,
    ...(prompt ? { additional_prompt: prompt } : {}),
  };
}
/** 按模型及操作构造提交请求，查询由宿主按路由发起。 */
export function request(input, sdk) {
  const b = input.body,
    a = input.inputs ?? b.inputs ?? [],
    op = input.operationId,
    m = input.modelId,
    p = String(b.prompt ?? '').trim(),
    send = (body) => sdk.http.request({ body });
  if (m === ANGLES) {
    if (op !== 'image.angle') throw Error('此型号仅用于图片多角度工具');
    return send(imageAngle(b, a, sdk));
  }
  if (m === 'MiniMax-H3-Image' && op === 'image.edit') return send(h3ImageEdit(b, p, sdk));
  if (op === 'image.generate') {
    const q = m === 'Qwen-Image-2.1';
    if (
      !p ||
      [...p].length > 7000 ||
      a.length > (q ? 10 : 16) ||
      a.some((x) => media(x) && media(x) !== 'image')
    )
      throw Error('提示词或参考图不合规');
    if (m === 'MiniMax-H3-Image') return send(h3ImageGenerate(b, a, p, sdk));
    if (!q) throw Error('未接入的生图型号');
    const aspect_ratio = pick(b.aspect_ratio ?? b.ratio, '1:1', QWEN, '画幅'),
      resolution = pick(b.resolution, '1K', ['1K', '2K'], '分辨率');
    const v = { prompt: p, resolution, aspect_ratio, model: m };
    if (a.length) v.reference_images = a.map((_, i) => ({ url: sdk.upload(i) }));
    return send(v);
  }
  if (m === 'MiniMax-H3') return send(h3Video(op, b, a, p, sdk));
  if (m === 'LongCat-Video-Avatar-1.6') return send(avatar(m, b, a, p, sdk));
  if (m === 'InfiniteTalk-Single' || m === 'InfiniteTalk-Multi') {
    const multi = m === 'InfiniteTalk-Multi',
      slot = multi ? 'participants' : 'audio';
    const tracks = a
      .map((x, i) => i)
      .filter(
        (i) => (a[i].slot === slot || !a[i].slot) && a[i].owner == null && media(a[i]) === 'audio',
      );
    if (multi ? tracks.length < 2 || tracks.length > 8 : tracks.length !== 1)
      throw Error(multi ? '多人对话需要 2～8 条人物音轨' : '单人对话需要一条驱动音轨');
    if (!multi && a.some((x) => x.owner != null || media(x) === 'mask' || x.slot === 'mask'))
      throw Error('单人对话不使用遮罩');
    if (a.some((x) => x.owner == null && media(x) === 'audio' && x.slot && x.slot !== slot))
      throw Error('请将音频放入当前型号的音轨槽');
    const mapped = a.map((x) =>
      x.slot === slot && x.owner == null ? { ...x, slot: 'participants' } : x,
    );
    const result = avatar('InfiniteTalk', b, mapped, p, sdk);
    result.mode = multi ? 'multi' : 'single';
    if (multi && tracks.every((i) => Number.isInteger(a[i].group) && a[i].group >= 0))
      result.participants = result.participants
        .map((v, i) => ({ v, group: a[tracks[i]].group }))
        .sort((x, y) => x.group - y.group)
        .map((x) => x.v);
    return send(result);
  }
  if (a.length !== 1) throw Error('超分需要一份源素材');
  if (m === 'SeedVR2-7B' && op === 'image.upscale') {
    const value = b.scale ?? 2,
      scale =
        typeof value === 'string'
          ? Number(value.trim().replace(/^[x×]\s*|\s*[x×倍]$/gi, ''))
          : value;
    if (!Number.isFinite(scale) || scale <= 0) throw Error('放大倍数须为有限正数');
    return send({ image: sdk.upload(0), scale });
  }
  if (m === 'RelayVSR' || m === 'SeedVR2-7B') return send({ video: sdk.upload(0) });
  throw Error('未接入的型号');
}
/** 解析服务回执并保留可用的结果地址。 */
export function response(input, sdk) {
  const b = input.body;
  if (b.error)
    throw Error([b.error.code ?? 'gateway_error', b.error.message].filter(Boolean).join(': '));
  if (input.phase === 'cancel')
    return {
      task: b.task_id,
      cancelled: !!b.task_id && b.action === 'delete' && b.status === 'cancelled',
    };
  if (input.phase === 'submit') {
    if (!b.task_id) throw Error('缺少任务编号');
    return sdk.poll(b.task_id);
  }
  const t = b.task;
  if (!t?.id) throw Error('缺少任务编号');
  if (t.status === 'queued' || t.status === 'running') return sdk.poll(t.id);
  if (t.status === 'succeeded') {
    const image =
        t.modality === 'image' ||
        input.operationId?.startsWith('image.') ||
        ['Qwen-Image-2.1', 'MiniMax-H3-Image', ANGLES].includes(input.modelId),
      u = t.content?.url ?? t.content?.path;
    if (!u) throw Error('缺少成片链接');
    return sdk.download(u, image ? 'image/png' : 'video/mp4', t.id);
  }
  return {
    task: t.id,
    status: 'failed',
    error:
      t.error ??
      (t.status === 'cancelled' ? { code: 'cancelled', message: '网关已取消任务' } : undefined),
  };
}
