import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';

const versionPattern = /^(?:0|[1-9]\d{0,6})(?:\.(?:0|[1-9]\d{0,6})){2}$/;
const minimumPattern = /^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}(?:-preview\.[1-9]\d{0,4})?$/;

/** 归档内的源码、内容和最终发布文件分别校验原始 UTF-8 字节。 */
export function digest(text) {
  return createHash('sha256').update(text).digest('hex');
}

/** 解包和构建都按客户端的规则校验完整标识。 */
export function assertPackageId(id) {
  assert(
    typeof id === 'string' &&
      id.length <= 80 &&
      /^custom\.[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(id),
    '插件标识应以 custom. 和小写字母开头，仅用小写字母、数字及分隔符 . 或 -，总长不超过 80 个字符',
  );
}

/** 拒绝符号链接、维护备份及未登记文件，构建进程不执行插件入口。 */
function filesIn(folder, prefix = '') {
  const files = {};
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    const key = prefix + entry.name;
    const path = join(folder, entry.name);
    if ((key === 'tests' || key === 'docs') && entry.isDirectory()) {
      Object.assign(files, filesIn(path, key + '/'));
      continue;
    }
    assert(
      entry.isFile() &&
        [
          'plugin.json',
          'index.ts',
          'index.js',
          'README.md',
          'tests/examples.json',
          'docs/requirements.md',
          'docs/api.md',
        ].includes(key),
      '不支持的插件文件 ' + key,
    );
    files[key] = new TextDecoder('utf-8', { fatal: true })
      .decode(readFileSync(path))
      .replaceAll('\r\n', '\n');
  }
  return files;
}

/** 对照桌面编辑器的文件结构组装单个可导入的分享包。 */
export function pack(folder) {
  const files = filesIn(folder);
  const manifest = JSON.parse(files['plugin.json']);
  const { packageId, version, minAppVersion, kind, title, description } = manifest;
  assertPackageId(packageId);
  assert(typeof version === 'string' && versionPattern.test(version), '插件版本应为三段整数');
  assert(
    typeof minAppVersion === 'string' &&
      minimumPattern.test(minAppVersion) &&
      minAppVersion.split(/\.|-preview\./).every((n) => Number(n) <= 65535),
    '请声明合法的 minAppVersion',
  );
  assert.equal(manifest.contract, 1);
  assert.equal(manifest.environment, 'matrix.host/1');
  assert(['extension', 'provider'].includes(kind), '插件类型无效');
  assert(
    typeof title === 'string' &&
      title &&
      title === title.trim() &&
      title.length <= 64 &&
      !/\p{Cc}/u.test(title),
    '插件名称无效',
  );
  assert(
    description === undefined ||
      (typeof description === 'string' &&
        description &&
        description === description.trim() &&
        description.length <= 320),
    '插件简介无效',
  );
  for (const field of [
    'script',
    'readme',
    'docs',
    'examples',
    'tests',
    'sources',
    'history',
    'maxAppVersion',
  ]) {
    assert(!Object.hasOwn(manifest, field), '清单中不支持 ' + field);
  }
  const readme = files['README.md'];
  if (readme) {
    assert(readme.length <= 16000, '说明过长');
    manifest.readme = readme;
  }
  for (const [key, limit] of [
    ['requirements', 16000],
    ['api', 24000],
  ]) {
    const text = files['docs/' + key + '.md'];
    if (!text?.trim()) continue;
    assert(text.length <= limit, '资料过长 ' + key);
    assert(
      !/(?:api[ _-]?key|token|password|secret|signature|authorization|cookie|密钥|密码|口令)["']?\s*[:=]|https?:\/\/[^\s"/]+@|https?:\/\/[^\s"]*[?#]|file:\/\//i.test(
        text.normalize('NFKC'),
      ),
      '开发资料含疑似私密信息',
    );
    manifest.docs ??= {};
    manifest.docs[key] = text;
  }
  const entries = ['ts', 'js'].filter((lang) => Object.hasOwn(files, 'index.' + lang));
  assert(entries.length <= 1, '只允许一个入口');
  if (entries.length) {
    const language = entries[0];
    const source = files['index.' + language];
    assert(source.trim() && source.length <= 49152, '入口为空或过长');
    const js = language === 'ts' ? stripTypeScriptTypes(source) : source;
    const check = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: js });
    assert.equal(check.status, 0, '入口语法错误');
    manifest.script = { language, source };
  }
  const examples =
    files['tests/examples.json'] === undefined ? [] : JSON.parse(files['tests/examples.json']);
  assert(Array.isArray(examples), '样例必须是数组');
  if (kind === 'extension') {
    assert(manifest.script && examples.length && examples.length <= 24, '扩展需要入口和测试样例');
    for (const example of examples) {
      assert(
        example.actionId &&
          example.kind &&
          ['node.toolbar', 'node.composer'].includes(example.at) &&
          Array.isArray(example.expect),
        '请检查扩展测试样例',
      );
    }
    manifest.examples = examples;
  } else if (manifest.adapter) {
    assert(
      ['openai.image', 'gemini.image'].includes(manifest.adapter) &&
        !manifest.script &&
        !examples.length,
      '兼容协议不使用脚本和路由样例',
    );
    assert(manifest.models?.length && manifest.capabilities?.length, '兼容协议缺少型号和能力');
  } else {
    const routes = [manifest, ...(manifest.routes ?? [])];
    assert.equal(examples.length, routes.length, '主路由和附加路由均需样例');
    for (const [i, route] of routes.entries()) {
      assert(
        !Object.hasOwn(route, 'tests') &&
          route.models?.length &&
          route.capabilities?.length &&
          examples[i]?.complete,
        '请检查供应商路由与完成样例',
      );
      route.tests = examples[i];
    }
  }
  const source = 'export default ' + JSON.stringify(manifest, null, 2) + ' as const;\n';
  assert(Buffer.byteLength(source) <= 131072, '插件声明过大');
  assert(
    !/\b(?:bearer|basic)\s+[\w.+/=-]{5,}|(?:sk|pk|ghp|gho|xoxb)[-_][\w-]{8,}|-----BEGIN [^\n]*PRIVATE KEY|\/(?:Users|home|private|var|tmp)\//i.test(
      source,
    ),
    '发现疑似凭据或本机路径',
  );
  const content = { schema: 1, format: 'share', packageId, source, digest: digest(source) };
  const data = JSON.stringify({ content, checksum: digest(JSON.stringify(content)) }, null, 2);
  return {
    data,
    entry: { packageId, version, minAppVersion, kind, title, description, sha256: digest(data) },
  };
}
