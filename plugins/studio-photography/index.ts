/** 注册图片工具栏与生成输入栏的修图操作。 */
export default function register(extension: Extension) {
  const portraitPrompt =
    '适度磨皮，淡化痘痘、色斑、细纹及黑眼圈，保留毛孔和真实皮肤纹理、自然肤色和人物辨识度，避免塑料感。';
  const facePrompt =
    '自然瘦脸、微调脸型，轻度矫正大小眼，优化鼻型和下颌线，整理牙齿并适度提亮。保留人物辨识度和原有表情，避免过度对称或变形。';
  const bodyPrompt =
    '轻度瘦身，适度收细手臂和腿部、收腹，优化肩颈线条与整体比例。保持关节、姿势和衣物纹理自然，避免背景直线变形。';

  extension.registerAction({
    id: 'portrait-retouch',
    title: '人像精修',
    icon: 'sparkles',
    mounts: [
      {
        at: 'node.toolbar',
        targets: ['image'],
        display: 'menu',
        requires: ['asset'],
        uses: ['nodes.createNext'],
      },
      { at: 'node.composer', targets: ['image'], display: 'direct', uses: ['composer.insert'] },
    ],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      if (ctx.at === 'node.composer') {
        await ctx.composer.insert(portraitPrompt);
      } else {
        await ctx.nodes.createNext('current', {
          kind: 'image',
          title: '人像精修草稿',
          draft: { prompt: portraitPrompt },
        });
      }
    },
  });
  extension.registerAction({
    id: 'face-shape',
    title: '五官塑形',
    icon: 'user',
    mounts: [
      {
        at: 'node.toolbar',
        targets: ['image'],
        display: 'menu',
        requires: ['asset'],
        uses: ['nodes.createNext'],
      },
      { at: 'node.composer', targets: ['image'], display: 'direct', uses: ['composer.insert'] },
    ],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      if (ctx.at === 'node.composer') {
        await ctx.composer.insert(facePrompt);
      } else {
        await ctx.nodes.createNext('current', {
          kind: 'image',
          title: '五官塑形草稿',
          draft: { prompt: facePrompt },
        });
      }
    },
  });
  extension.registerAction({
    id: 'body-shape',
    title: '体型塑造',
    icon: 'user',
    mounts: [
      {
        at: 'node.toolbar',
        targets: ['image'],
        display: 'menu',
        requires: ['asset'],
        uses: ['nodes.createNext'],
      },
      { at: 'node.composer', targets: ['image'], display: 'direct', uses: ['composer.insert'] },
    ],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      if (ctx.at === 'node.composer') {
        await ctx.composer.insert(bodyPrompt);
      } else {
        await ctx.nodes.createNext('current', {
          kind: 'image',
          title: '体型塑造草稿',
          draft: { prompt: bodyPrompt },
        });
      }
    },
  });
  extension.registerAction({
    id: 'color-tone',
    title: '色彩与影调调整',
    icon: 'palette',
    mounts: [{ at: 'node.toolbar', targets: ['image'], display: 'menu', requires: ['asset'] }],
    uses: ['nodes.createNext'],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      await ctx.nodes.createNext('current', {
        kind: 'image',
        title: '色彩与影调调整草稿',
        draft: {
          prompt:
            '校正白平衡和曝光，统一人物面部与身体肤色，保留高光及暗部细节。适度色彩分级，统一摄影风格，避免偏色和过饱和。',
        },
      });
    },
  });
  extension.registerAction({
    id: 'cleanup',
    title: '瑕疵与杂物消除',
    icon: 'wand',
    mounts: [{ at: 'node.toolbar', targets: ['image'], display: 'menu', requires: ['asset'] }],
    uses: ['nodes.createNext'],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      await ctx.nodes.createNext('current', {
        kind: 'image',
        title: '瑕疵与杂物消除草稿',
        draft: {
          prompt:
            '去除非主体路人、穿帮物件、飞散杂发、衣服污渍及背景杂物。按原图纹理、透视和光影自然补全清理区域，保留主体及必要的场景元素。',
        },
      });
    },
  });
  extension.registerAction({
    id: 'background-edit',
    title: '背景替换与扩展',
    icon: 'layers',
    mounts: [{ at: 'node.toolbar', targets: ['image'], display: 'menu', requires: ['asset'] }],
    uses: ['nodes.createNext'],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      await ctx.nodes.createNext('current', {
        kind: 'image',
        title: '背景替换与扩展草稿',
        draft: {
          prompt:
            '精细抠出人物，保留发丝和半透明衣料边缘。替换或重构背景并自然延展画幅，保持人物身份、姿势和服饰不变。匹配新背景的尺度、透视、光照、色温和景深，消除白边与接缝。',
        },
      });
    },
  });
  extension.registerAction({
    id: 'relight',
    title: '光影重塑',
    icon: 'light',
    mounts: [{ at: 'node.toolbar', targets: ['image'], display: 'menu', requires: ['asset'] }],
    uses: ['nodes.createNext'],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      await ctx.nodes.createNext('current', {
        kind: 'image',
        title: '光影重塑草稿',
        draft: {
          prompt:
            '为面部柔和补光，修复过重阴影，重塑自然的立体明暗层次。调整轮廓光与环境光，保持光向统一、阴影过渡柔和，保留皮肤纹理并避免过曝。',
        },
      });
    },
  });
  extension.registerAction({
    id: 'styling',
    title: '服装与妆发优化',
    icon: 'sparkles',
    mounts: [{ at: 'node.toolbar', targets: ['image'], display: 'menu', requires: ['asset'] }],
    uses: ['nodes.createNext'],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      await ctx.nodes.createNext('current', {
        kind: 'image',
        title: '服装与妆发优化草稿',
        draft: {
          prompt:
            '修整衣物褶皱及婚纱裙摆，保留面料、蕾丝和缝线细节。自然修补发际线、调整发量并适度优化妆容，保持人物辨识度，避免发片感和浓重磨皮。',
        },
      });
    },
  });
  extension.registerAction({
    id: 'image-restore',
    title: '画质增强与修复',
    icon: 'image',
    mounts: [{ at: 'node.toolbar', targets: ['image'], display: 'menu', requires: ['asset'] }],
    uses: ['nodes.createNext'],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      await ctx.nodes.createNext('current', {
        kind: 'image',
        title: '画质增强与修复草稿',
        draft: {
          prompt:
            '进行超分辨率增强、降噪、去模糊及轻度失焦补救。恢复可信的面部和衣物细节，避免虚构五官、锐化光晕或涂抹感；保留原图构图与人物身份。',
        },
      });
    },
  });
  extension.registerAction({
    id: 'person-scene',
    title: '人物换景',
    icon: 'layers',
    mounts: [{ at: 'node.toolbar', targets: ['image'], display: 'menu', requires: ['asset'] }],
    uses: ['tools.image-cutout', 'canvas.apply'],
    /** 根据入口更新提示词或创建相连的图片草稿。 */
    async run(ctx) {
      if (!ctx.node.asset) return;
      const person = await ctx.tools.run('image-cutout', { source: ctx.node.asset, via: 'local' });
      if (!person.asset) return;
      await ctx.canvas.apply([
        {
          key: 'person',
          kind: 'image',
          title: '人物抠图结果',
          asset: person.asset,
          from: ['current'],
        },
        { key: 'scene', kind: 'image', title: '景色输入', draft: { prompt: '' }, from: [] },
        {
          key: 'replace',
          kind: 'image',
          title: '人物换景草稿',
          from: ['person', 'scene'],
          draft: {
            prompt:
              '以第一张图的抠图人物为唯一主体，以第二张图为新背景。保留人物身份、五官、姿态、发丝和服饰细节。匹配背景的比例、机位、透视、景深、光向和色温，按需加入接触阴影与环境反光，清理抠图白边，避免悬浮感和拼贴感。',
          },
        },
      ]);
    },
  });
}
