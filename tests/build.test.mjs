import assert from 'node:assert/strict';
import test from 'node:test';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from '../scripts/build.mjs';
import { unpack } from '../scripts/unpack.mjs';
import { digest, pack } from '../scripts/package.mjs';

/** 每次使用独立副本，避免版本测试改动真实插件。 */
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'matrix-plugins-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, 'plugins/shot-pair');
  cpSync(new URL('../plugins/shot-pair/', import.meta.url), folder, { recursive: true });
  const file = join(folder, 'plugin.json');
  const header = JSON.parse(readFileSync(file, 'utf8'));
  return {
    root,
    folder,
    header,
    /** 只对副本覆盖测试字段。 */
    edit(changes) {
      writeFileSync(file, JSON.stringify({ ...header, ...changes }));
    },
  };
}

test('同一源码跨市场批次保持完全一致的分享包，三层摘要均可复核', (t) => {
  const { root, header } = workspace(t);
  const first = build(root, 'market-8');
  const next = build(root, 'market-9', first.plugins);
  assert.deepEqual(first.plugins, next.plugins);
  assert.equal(next.tag, 'market-9');
  const data = readFileSync(join(root, 'dist', header.packageId + '.matrix-plugin.json'), 'utf8');
  const { content, checksum } = JSON.parse(data);
  assert.equal(next.plugins[0].sha256, digest(data));
  assert.equal(checksum, digest(JSON.stringify(content)));
  assert.equal(content.format, 'share');
  assert.equal(content.history, undefined);
  assert.equal(content.digest, digest(content.source));
  const value = JSON.parse(content.source.slice('export default '.length, -' as const;\n'.length));
  assert.equal(value.minAppVersion, header.minAppVersion);
  assert(value.examples.length && value.script.source.includes('registerAction'));
});

test('同版本替换、降级和非法版本均被拒绝，预览版下限可独立提高', (t) => {
  const { root, edit } = workspace(t);
  edit({ version: '1.9.0' });
  const { plugins } = build(root, 'market-1');
  for (const change of [
    { version: '1.8.0' },
    { version: '1.9.0', title: '变更' },
    { version: '1.10.0', minAppVersion: '0.1.0-preview.0' },
    { version: '1.10.0', minAppVersion: undefined },
    { version: '1.10.0', minAppVersion: '1.0.65536' },
  ]) {
    edit(change);
    assert.throws(() => build(root, 'market-2', plugins));
  }
  edit({ version: '1.10.0', minAppVersion: '0.1.0-preview.10' });
  assert.equal(build(root, 'market-2', plugins).plugins[0].version, '1.10.0');
});

test('拒绝重复标识、额外文件和双入口', (t) => {
  const { root, folder } = workspace(t);
  for (const name of ['index.js', 'private.txt']) {
    const file = join(folder, name);
    writeFileSync(file, '');
    assert.throws(() => build(root, 'market-1'));
    rmSync(file);
  }
  cpSync(folder, join(root, 'plugins/copy'), { recursive: true });
  assert.throws(() => build(root, 'market-1'), /重复/);
});

test('兼容供应商可无脚本，多路由供应商的样例按声明顺序组装', (t) => {
  const { root, folder, edit } = workspace(t);
  rmSync(join(folder, 'index.ts'));
  const file = join(folder, 'tests/examples.json');
  rmSync(file);
  const route = {
    models: ['test-image'],
    capabilities: [{ operationId: 'image.generate', fields: [] }],
  };
  edit({ kind: 'provider', adapter: 'openai.image', ...route });
  assert.equal(build(root, 'market-1').plugins[0].kind, 'provider');
  edit({ kind: 'provider', ...route, routes: [{ ...route, models: ['test-b'] }] });
  assert.throws(() => build(root, 'market-2'));
  writeFileSync(
    file,
    JSON.stringify([{ complete: { result: 'a' } }, { complete: { result: 'b' } }]),
  );
  const { plugins } = build(root, 'market-2');
  const { content } = JSON.parse(
    readFileSync(join(root, 'dist/' + plugins[0].packageId + '.matrix-plugin.json'), 'utf8'),
  );
  const value = JSON.parse(content.source.slice('export default '.length, -' as const;\n'.length));
  assert.equal(value.tests.complete.result, 'a');
  assert.equal(value.routes[0].tests.complete.result, 'b');
});

test('分享包还原后可以重新构建，拒绝覆盖已有目录、篡改源码和私有备份', (t) => {
  const { root, folder } = workspace(t);
  const { data } = pack(folder);
  assert.throws(() => unpack(root, data), { code: 'EEXIST' });
  rmSync(folder, { recursive: true });
  const invalid = JSON.parse(data);
  invalid.content.format = 'backup';
  invalid.checksum = digest(JSON.stringify(invalid.content));
  assert.throws(() => unpack(root, JSON.stringify(invalid)), /备份/);
  assert.throws(() => unpack(root, data.replace('双镜头', '其他')), /校验/);
  const restored = unpack(root, data);
  assert.equal(pack(restored).data, data);
});
