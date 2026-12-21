/** 在图片上一次建立两个运镜方向相反的草稿，保留原图作为共同参考。 */
export default function register(extension: Extension) {
  extension.registerAction({
    id: 'pair',
    title: '双镜头草稿',
    icon: 'clapperboard',
    mounts: [{ at: 'node.toolbar', targets: ['image'], requires: ['asset'], display: 'direct' }],
    uses: ['canvas.apply'],
    /** 一次提交两个节点，用户可以整体撤销。 */
    async run(ctx) {
      await ctx.canvas.apply([
        {
          key: 'closer',
          kind: 'video',
          title: '推进镜头',
          draft: { prompt: '缓慢向主体推进，焦点保持在主体上，突出细节，保持原有光线。' },
          from: ['current'],
        },
        {
          key: 'wider',
          kind: 'video',
          title: '拉远镜头',
          draft: { prompt: '从主体缓慢拉远，逐步展现周围环境，保持画面稳定和空间连续。' },
          from: ['current'],
        },
      ]);
    },
  });
}
