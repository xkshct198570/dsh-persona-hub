import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { importPersona, deletePersona, findPersonaUsage, isUserPersona } from '../src/host/persona-admin.js'
import { listPersonas, readPersona, SHIPPED_PROMPTS_DIR } from '../src/host/persona-store.js'

function withHome(fn) {
  const home = mkdtempSync(join(tmpdir(), 'dshhome-'))
  const old = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const cfg = { assets: { dir: join(home, 'prompts') } }
  try { return fn(cfg, home) } finally { if (old === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = old }
}

test('导入：写 prompts/key.txt 与 meta.json（原子写、0600）', () => withHome((cfg, home) => {
  const r = importPersona(cfg, { key: 'newone', name: '新角色', text: '你是新角色，说话简短。' })
  assert.equal(r.ok, true)
  assert.equal(readFileSync(join(home, 'prompts', 'newone.txt'), 'utf8'), '你是新角色，说话简短。')
  const meta = JSON.parse(readFileSync(join(home, 'persona-hub', 'meta.json'), 'utf8'))
  assert.equal(meta.newone.name, '新角色')
  assert.equal(listPersonas(cfg).find((x) => x.key === 'newone').origin, 'user')
  assert.equal(readPersona(cfg, 'newone').text, '你是新角色，说话简短。')
}))

test('重复 key 拒绝；overwrite 可覆盖', () => withHome((cfg) => {
  assert.equal(importPersona(cfg, { key: 'dup', text: 'a' }).ok, true)
  const again = importPersona(cfg, { key: 'dup', text: 'b' })
  assert.equal(again.ok, false)
  assert.equal(again.error, 'persona_exists')
  assert.equal(importPersona(cfg, { key: 'dup', text: 'b', overwrite: true }).ok, true)
  assert.equal(readPersona(cfg, 'dup').text, 'b')
}))

test('key 白名单/空文本拒绝', () => withHome((cfg) => {
  assert.equal(importPersona(cfg, { key: '../x', text: 'a' }).error, 'invalid_key')
  assert.equal(importPersona(cfg, { key: 'ok', text: '   ' }).error, 'empty_text')
}))

test('删除只删用户副本；出厂角色拒绝', () => withHome((cfg) => {
  assert.equal(isUserPersona(cfg, 'bigfish'), false)
  assert.equal(deletePersona(cfg, 'bigfish').error, 'persona_shipped_immutable')
  importPersona(cfg, { key: 'tmpone', text: 't' })
  assert.equal(deletePersona(cfg, 'tmpone').ok, true)
  assert.equal(existsSync(join(process.env.DSH_HOME || '', 'prompts', 'tmpone.txt')), false)
}))

test('被引用时需 force；usage 能指出 dsh/bots', () => withHome((cfg) => {
  importPersona(cfg, { key: 'used', text: 'u' })
  const config = { dsh: { enabled: true, defaultPersona: 'used' },
    bots: { b1: { private: { enabled: true, defaultPersona: 'used', bindings: {} }, group: { enabled: true, defaultPersona: '', bindings: { g1: 'used' } } } } }
  const usage = findPersonaUsage(config, 'used')
  assert.equal(usage.length, 3)
  const blocked = deletePersona(cfg, 'used', { config })
  assert.equal(blocked.error, 'persona_in_use')
  assert.equal(deletePersona(cfg, 'used', { config, force: true }).ok, true)
}))

test('assets.dir 指向出厂目录：导入/删除拒绝，绝不改包内资产', () => withHome(() => {
  const cfg = { assets: { dir: SHIPPED_PROMPTS_DIR } }
  const write = importPersona(cfg, { key: 'bigfish', text: '想覆盖出厂正文', overwrite: true })
  assert.equal(write.ok, false)
  assert.equal(write.error, 'assets_dir_shipped')
  const remove = deletePersona(cfg, 'bigfish', { force: true })
  assert.equal(remove.ok, false)
  assert.equal(remove.error, 'assets_dir_shipped')
  assert.equal(existsSync(join(SHIPPED_PROMPTS_DIR, 'bigfish.txt')), true, '包内 bigfish.txt 必须还在')
}))

test('引用扫描看全量引用：关闭的 dsh/通道也算（删除后不许留指向缺失资产的配置）', () => withHome((cfg) => {
  importPersona(cfg, { key: 'usedoff', text: 'u' })
  for (const off of [false, 0, '']) {
    const config = { dsh: { enabled: off, defaultPersona: 'usedoff' },
      bots: { b1: { enabled: false, private: { enabled: false, defaultPersona: 'usedoff', bindings: {} }, group: { enabled: true, defaultPersona: '', bindings: {} } } } }
    const usage = findPersonaUsage(config, 'usedoff')
    assert.deepEqual(usage.map((row) => row.where), ['dsh.defaultPersona', 'bots.b1.private.defaultPersona'], `dsh.enabled=${JSON.stringify(off)} 仍算引用`)
    assert.equal(deletePersona(cfg, 'usedoff', { config }).error, 'persona_in_use', '未 force 必须 409')
  }
}))
