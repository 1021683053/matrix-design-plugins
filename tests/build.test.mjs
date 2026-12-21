import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { build } from '../scripts/build.mjs';
import { unpack } from '../scripts/unpack.mjs';
import { digest, pack } from '../scripts/package.mjs';

/** 每次使用独立副本，避免版本测试改动真实插件。 */
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'matrix-plugins-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, 'plugins/demo');
  mkdirSync(join(folder, 'tests'), { recursive: true });
  const file = join(folder, 'plugin.json');
  const header = {
    packageId: 'custom.test-example',
    contract: 1,
    version: '1.0.0',
    minAppVersion: '0.1.0-preview.1',
    environment: 'matrix.host/1',
    kind: 'extension',
    title: '测试插件',
  };
  writeFileSync(file, JSON.stringify(header));
  writeFileSync(join(folder, 'README.md'), '测试用扩展。');
  writeFileSync(
    join(folder, 'index.ts'),
    '/** 提供语法验证样例。 */\nexport default function register(extension: Extension) { extension.registerAction({}); }',
  );
  writeFileSync(
    join(folder, 'tests/examples.json'),
    JSON.stringify([{ actionId: 'test', at: 'node.toolbar', kind: 'image', expect: [] }]),
  );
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
  for (const tag of ['market-8', 'market.0', 'market.08', 'market/8', 'marketX8'])
    assert.throws(() => build(root, tag));
  const first = build(root, 'market.8');
  const next = build(root, 'market.9', first.plugins);
  assert.deepEqual(first.plugins, next.plugins);
  assert.equal(next.tag, 'market.9');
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
  const { plugins } = build(root, 'market.1');
  for (const change of [
    { version: '1.8.0' },
    { version: '1.9.0', title: '变更' },
    { version: '1.10.0', minAppVersion: '0.1.0-preview.0' },
    { version: '1.10.0', minAppVersion: undefined },
    { version: '1.10.0', minAppVersion: '1.0.65536' },
  ]) {
    edit(change);
    assert.throws(() => build(root, 'market.2', plugins));
  }
  edit({ version: '1.10.0', minAppVersion: '0.1.0-preview.10' });
  assert.equal(build(root, 'market.2', plugins).plugins[0].version, '1.10.0');
});

test('拒绝重复标识、额外文件和双入口', (t) => {
  const { root, folder } = workspace(t);
  for (const name of ['index.js', 'private.txt']) {
    const file = join(folder, name);
    writeFileSync(file, '');
    assert.throws(() => build(root, 'market.1'));
    rmSync(file);
  }
  cpSync(folder, join(root, 'plugins/copy'), { recursive: true });
  assert.throws(() => build(root, 'market.1'), /重复/);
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
  assert.equal(build(root, 'market.1').plugins[0].kind, 'provider');
  edit({ kind: 'provider', ...route, routes: [{ ...route, models: ['test-b'] }] });
  assert.throws(() => build(root, 'market.2'));
  writeFileSync(
    file,
    JSON.stringify([{ complete: { result: 'a' } }, { complete: { result: 'b' } }]),
  );
  const { plugins } = build(root, 'market.2');
  const { content } = JSON.parse(
    readFileSync(join(root, 'dist/' + plugins[0].packageId + '.matrix-plugin.json'), 'utf8'),
  );
  const value = JSON.parse(content.source.slice('export default '.length, -' as const;\n'.length));
  assert.equal(value.tests.complete.result, 'a');
  assert.equal(value.routes[0].tests.complete.result, 'b');
});

test('分享包还原后可以重新构建，重复导入无变化，拒绝篡改源码和私有备份', (t) => {
  const { root, folder } = workspace(t);
  const { data } = pack(folder);
  assert.equal(unpack(root, data), folder);
  rmSync(folder, { recursive: true });
  const invalid = JSON.parse(data);
  invalid.content.format = 'backup';
  invalid.checksum = digest(JSON.stringify(invalid.content));
  assert.throws(() => unpack(root, JSON.stringify(invalid)), /备份/);
  assert.throws(() => unpack(root, data.replace('测试插件', '其他')), /校验/);
  const restored = unpack(root, data);
  assert.equal(pack(restored).data, data);
});

test('同标识按实际目录更新，拒绝降级、同版改写和无效入口，保留原件', (t) => {
  const { root, folder } = workspace(t);
  const other = workspace(t);
  const original = pack(folder);
  other.edit({ title: '修改但未升级' });
  assert.throws(() => unpack(root, pack(other.folder).data), /提高插件版本/);
  assert.equal(pack(folder).data, original.data);
  other.edit({
    kind: 'provider',
    adapter: 'openai.image',
    version: '2.0.0',
    models: ['example'],
    capabilities: [{}],
  });
  const wrongKind = JSON.parse(original.data);
  const provider = JSON.parse(readFileSync(join(other.folder, 'plugin.json'), 'utf8'));
  wrongKind.content.source = 'export default ' + JSON.stringify(provider) + ' as const;';
  wrongKind.content.digest = digest(wrongKind.content.source);
  wrongKind.checksum = digest(JSON.stringify(wrongKind.content));
  assert.throws(() => unpack(root, JSON.stringify(wrongKind)), /更换类型/);
  other.edit({ version: '2.0.0' });
  rmSync(join(other.folder, 'README.md'));
  const updated = pack(other.folder);
  assert.equal(unpack(root, updated.data), folder);
  assert.equal(pack(folder).data, updated.data);
  assert.throws(() => unpack(root, original.data), /提高插件版本/);
  const broken = JSON.parse(updated.data);
  broken.content.source = broken.content.source
    .replace('2.0.0', '3.0.0')
    .replace('function register', 'function !');
  broken.content.digest = digest(broken.content.source);
  broken.checksum = digest(JSON.stringify(broken.content));
  assert.throws(() => unpack(root, JSON.stringify(broken)), /语法|Unexpected|Expected/);
  assert.equal(pack(folder).data, updated.data);
});

test('所有上架插件的分享包都能独立还原并逐字节重新构建', (t) => {
  const { root, folder } = workspace(t);
  rmSync(folder, { recursive: true });
  const plugins = new URL('../plugins/', import.meta.url);
  for (const name of readdirSync(plugins)) {
    if (name === '.DS_Store') continue;
    const { data } = pack(fileURLToPath(new URL(name + '/', plugins)));
    assert.equal(pack(unpack(root, data)).data, data);
  }
});

test('开发资料随版本发布，拒绝私密内容、未知文件和越界路径', (t) => {
  const { root, folder, edit } = workspace(t);
  const docs = join(folder, 'docs');
  mkdirSync(docs);
  writeFileSync(join(docs, 'requirements.md'), '保留原图。\r\n');
  const api = join(docs, 'api.md');
  writeFileSync(api, '使用画布接口。');
  const original = pack(folder);
  const copy = workspace(t);
  rmSync(copy.folder, { recursive: true });
  const restored = unpack(copy.root, original.data);
  assert.equal(readFileSync(join(restored, 'docs/requirements.md'), 'utf8'), '保留原图。\n');
  assert.equal(readFileSync(join(restored, 'docs/api.md'), 'utf8'), '使用画布接口。');
  assert.equal(JSON.parse(readFileSync(join(restored, 'plugin.json'), 'utf8')).docs, undefined);
  writeFileSync(api, '新增画布操作。');
  assert.throws(() => build(root, 'market.2', [original.entry]), /提高插件版本/);
  for (const value of ['token=example', 'https://example.org/path?id=1', '文'.repeat(24001)]) {
    writeFileSync(api, value);
    assert.throws(() => pack(folder), /开发资料|资料过长/);
  }
  writeFileSync(api, '使用画布接口。');
  edit({ docs: { api: '重复声明' } });
  assert.throws(() => pack(folder), /清单/);
  writeFileSync(join(docs, 'notes.md'), '个人笔记');
  assert.throws(() => pack(folder), /不支持的插件文件/);
  const bad = JSON.parse(original.data);
  bad.content.source = bad.content.source.replace('"api":', '"../notes":');
  bad.content.digest = digest(bad.content.source);
  bad.checksum = digest(JSON.stringify(bad.content));
  assert.throws(() => unpack(copy.root, JSON.stringify(bad)), /开发资料格式无效/);
  assert.equal(pack(restored).data, original.data);
});

test('供应商保留接口原文，PrismForge 的分享包和索引不携带真实站点', () => {
  const prism = pack(fileURLToPath(new URL('../plugins/prismforge/', import.meta.url)));
  const compshare = pack(fileURLToPath(new URL('../plugins/compshare/', import.meta.url)));
  for (const item of [prism, compshare]) {
    const { source } = JSON.parse(item.data).content;
    const manifest = JSON.parse(source.slice('export default '.length, -' as const;\n'.length));
    const references = manifest.docs.api.split('## 接口原文')[1];
    const links = [...references.matchAll(/^- \[[^\]]+\]\(([^)]+)\)$/gm)].map((m) => m[1]);
    assert(new Set(links).size >= 8);
    if (item === prism) {
      assert(links.every((path) => /^\/docs\/[\w-]+$/.test(path)));
      assert(!manifest.connection?.defaultURL);
      // 分享包只允许示例素材的保留域名，失败时不打印实际地址。
      assert(!/https?:\/\/(?!example\.com\/)/i.test(JSON.stringify(item)));
      assert(!/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(source));
    } else {
      assert(links.every((url) => url.startsWith('https://www.compshare.cn/docs/')));
    }
  }
});
