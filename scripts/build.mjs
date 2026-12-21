import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pack } from './package.mjs';

/** 同一插件只允许按三段数字递增，同版本内容变化会导致客户端无法判断更新。 */
export function checkVersion(current, previous) {
  if (!previous) return;
  assert.equal(current.kind, previous.kind, '已发布的插件不能更换类型');
  const old = previous.version.split('.').map(Number);
  const difference = current.version
    .split('.')
    .map((part, i) => Number(part) - old[i])
    .find((n) => n !== 0);
  assert(
    difference > 0 || (!difference && current.sha256 === previous.sha256),
    current.packageId + ' 的内容变更需要提高插件版本',
  );
}

/** 索引与全部附件来自同一份检出目录，先完整校验，后写入可重新生成的产物。 */
export function build(root, tag, previous = []) {
  assert.match(tag, /^market\.[1-9]\d{0,11}$/);
  const plugins = join(root, 'plugins');
  const packages = new Map();
  for (const folder of readdirSync(plugins, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name, 'en'),
  )) {
    if (folder.name === '.DS_Store') continue;
    assert(folder.isDirectory() && /^[a-z][a-z0-9-]*$/.test(folder.name), '插件目录无效');
    const pkg = pack(join(plugins, folder.name));
    const id = pkg.entry.packageId;
    assert(!packages.has(id), '重复的插件标识 ' + id);
    checkVersion(
      pkg.entry,
      previous.find((item) => item.packageId === id),
    );
    packages.set(id, pkg);
  }
  assert(packages.size <= 999, '附件数量超限');
  const index = { schema: 1, tag, plugins: Array.from(packages.values(), (pkg) => pkg.entry) };
  const dist = join(root, 'dist');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist);
  for (const [id, pkg] of packages) writeFileSync(join(dist, id + '.matrix-plugin.json'), pkg.data);
  writeFileSync(join(dist, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  return index;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const previous = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')).plugins : [];
  const result = build(
    fileURLToPath(new URL('../', import.meta.url)),
    process.env.MARKET_TAG ?? 'market.1',
    previous,
  );
  console.log('已构建', result.tag, '共', result.plugins.length, '个插件');
}
