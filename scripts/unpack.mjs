import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { digest } from './package.mjs';

/** 只还原指定的分享字段，不加载或执行插件代码，也不写入已有目录。 */
export function unpack(root, data, minimum) {
  const { content, checksum } = JSON.parse(data);
  assert(
    content?.schema === 1 && content.format === 'share' && !Object.hasOwn(content, 'history'),
    '只接受「导出插件」生成的分享包，维护备份不能投稿',
  );
  assert.equal(checksum, digest(JSON.stringify(content)), '分享包校验失败');
  assert.equal(content.digest, digest(content.source), '源码校验失败');
  const match = /^export default\s+(\{[\s\S]*\})\s+as const;?$/.exec(content.source.trim());
  assert(match, '声明格式无效');
  const { readme, script, examples, tests, ...header } = JSON.parse(match[1]);
  assert.equal(header.packageId, content.packageId);
  assert.match(header.packageId, /^custom\.[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/);
  header.minAppVersion ??= minimum;
  assert(header.minAppVersion, '请在文件名后提供已验证的最低客户端版本，例如 0.1.0-preview.1');
  const samples =
    header.kind === 'extension'
      ? examples
      : header.adapter
        ? undefined
        : [
            tests,
            ...(header.routes ?? []).map((route) => {
              const item = route.tests;
              delete route.tests;
              return item;
            }),
          ];
  if (script)
    assert(
      ['js', 'ts'].includes(script.language) && typeof script.source === 'string',
      '入口格式无效',
    );
  const folder = join(root, 'plugins', header.packageId.slice(7).replaceAll('.', '-'));
  mkdirSync(folder);
  writeFileSync(join(folder, 'plugin.json'), JSON.stringify(header, null, 2) + '\n');
  if (readme) writeFileSync(join(folder, 'README.md'), readme);
  if (script) writeFileSync(join(folder, 'index.' + script.language), script.source);
  if (samples) {
    mkdirSync(join(folder, 'tests'));
    writeFileSync(join(folder, 'tests/examples.json'), JSON.stringify(samples, null, 2) + '\n');
  }
  return folder;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert(process.argv[2], '请指定分享包文件');
  const root = fileURLToPath(new URL('../', import.meta.url));
  const folder = unpack(root, readFileSync(process.argv[2], 'utf8'), process.argv[3]);
  console.log('已还原到', folder, '，请核对源码、样例和最低客户端版本后运行 npm run check');
}
