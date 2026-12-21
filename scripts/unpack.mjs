import assert from 'node:assert/strict';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { checkVersion } from './build.mjs';
import { assertPackageId, digest, pack } from './package.mjs';

/** 只还原指定的分享字段，校验期间不加载或执行插件代码。 */
function extract(folder, data, minimum, id) {
  const { content, checksum } = JSON.parse(data);
  assert(
    content?.schema === 1 && content.format === 'share' && !Object.hasOwn(content, 'history'),
    '只接受「导出插件」生成的分享包，不能发布维护备份',
  );
  assert.equal(checksum, digest(JSON.stringify(content)), '分享包校验失败');
  assert.equal(content.digest, digest(content.source), '源码校验失败');
  const match = /^export default\s+(\{[\s\S]*\})\s+as const;?$/.exec(content.source.trim());
  assert(match, '声明格式无效');
  const { readme, docs, script, examples, tests, ...header } = JSON.parse(match[1]);
  assert.equal(header.packageId, content.packageId);
  assertPackageId(header.packageId);
  if (id !== undefined) {
    // 只替换清单身份，入口、开发资料和其他插件的依赖标识保持原样。
    header.packageId = id.startsWith('custom.') ? id : 'custom.' + id;
    assertPackageId(header.packageId);
    assert(
      !header.requires?.some((dep) => dep.packageId === header.packageId),
      '新标识与依赖插件相同，插件不能依赖自身',
    );
  }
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
  mkdirSync(folder);
  writeFileSync(join(folder, 'plugin.json'), JSON.stringify(header, null, 2) + '\n');
  if (readme) writeFileSync(join(folder, 'README.md'), readme);
  if (docs !== undefined) {
    assert(
      docs && typeof docs === 'object' && !Array.isArray(docs) && Object.keys(docs).length,
      '开发资料格式无效',
    );
    mkdirSync(join(folder, 'docs'));
    for (const [key, text] of Object.entries(docs)) {
      assert(
        ['requirements', 'api'].includes(key) && typeof text === 'string' && text.trim(),
        '开发资料格式无效',
      );
      writeFileSync(join(folder, 'docs', key + '.md'), text);
    }
  }
  if (script) writeFileSync(join(folder, 'index.' + script.language), script.source);
  if (samples) {
    mkdirSync(join(folder, 'tests'));
    writeFileSync(join(folder, 'tests/examples.json'), JSON.stringify(samples, null, 2) + '\n');
  }
  return { entry: pack(folder).entry, originalId: content.packageId };
}

/** 按清单身份定位插件，允许仓库目录使用可读名称。禁止穿过符号链接或覆盖同名目录。 */
export function unpack(root, data, minimum, id) {
  const plugins = join(root, 'plugins');
  assert(lstatSync(plugins).isDirectory(), '插件根目录无效');
  const temp = mkdtempSync(join(root, '.unpack-'));
  const staged = join(temp, 'new');
  const backup = join(temp, 'previous');
  let moved = false;
  try {
    const { entry, originalId } = extract(staged, data, minimum, id);
    const converting = entry.packageId !== originalId;
    let current;
    const names = readdirSync(plugins, { withFileTypes: true });
    for (const dir of names) {
      if (dir.name === '.DS_Store') continue;
      assert(dir.isDirectory(), '插件目录无效');
      const folder = join(plugins, dir.name);
      const file = join(folder, 'plugin.json');
      assert(lstatSync(file).isFile(), '插件清单无效');
      const existingId = JSON.parse(readFileSync(file, 'utf8')).packageId;
      if (converting)
        assert(existingId !== originalId, '原插件已入库，更新时请保留原标识并省略 --id');
      if (existingId !== entry.packageId) continue;
      assert(!current, '重复的插件标识 ' + entry.packageId);
      current = folder;
    }
    const name = entry.packageId.slice(7).replaceAll('.', '-');
    const target = current ?? join(plugins, name);
    if (current) {
      const previous = pack(current).entry;
      if (entry.sha256 === previous.sha256) return current;
      assert(!converting, '目标标识已存在，请从使用该标识的插件导出更新包并省略 --id');
      checkVersion(entry, previous);
      renameSync(current, backup);
      moved = true;
    } else {
      assert(!names.some((dir) => dir.name.toLowerCase() === name), '目标目录已被其他插件使用');
    }
    try {
      renameSync(staged, target);
      moved = false;
    } catch (error) {
      if (moved) {
        renameSync(backup, target);
        moved = false;
      }
      throw error;
    }
    return target;
  } finally {
    // 若操作系统连还原也拒绝，保留原目录供恢复。
    if (!moved) rmSync(temp, { recursive: true, force: true });
  }
}

// macOS 的临时目录可能经过符号链接，比较真实路径才能识别命令行入口。
const entryFile = process.argv[1];
if (entryFile && existsSync(entryFile) && realpathSync(entryFile) === import.meta.filename) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { id: { type: 'string', multiple: true } },
  });
  assert(
    positionals.length >= 1 && positionals.length <= 2 && (values.id?.length ?? 0) <= 1,
    '请使用 npm run unpack -- <分享包路径> [最低客户端版本] [--id 插件标识]',
  );
  const [file, minimum] = positionals;
  const root = fileURLToPath(new URL('../', import.meta.url));
  const folder = unpack(root, readFileSync(file, 'utf8'), minimum, values.id?.[0]);
  console.log('已还原到', folder, '，请核对源码、样例和最低客户端版本后运行 npm run check');
  if (values.id) {
    const { packageId } = JSON.parse(readFileSync(join(folder, 'plugin.json'), 'utf8'));
    console.log(`构建后请导入 dist/${packageId}.matrix-plugin.json 继续开发，后续更新省略 --id。`);
  }
}
