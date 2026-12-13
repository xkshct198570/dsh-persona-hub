/**
 * 0.6.x 审查修复的定向回归（新文件，不动既有用例基线）。
 *
 * 覆盖本轮实测缺陷：
 * - service version 必须等于 package.json（禁止再写死）；
 * - 保存后镜像必须是 schema 归一形状（旧实例抢写会丢 platform/enabled）；
 * - PATCH 语义：缺 dsh/bots 沿用当前，不再 400；
 * - 同一次保存「换资产目录 + 选新目录角色」必须通过；
 * - 远端 /resolve 不泄 avatar；
 * - 空正文按"无人设"处理（resolver null / hook 不注入），与 Python 网关同口径。
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { VERSION } from '../index.js'
import { createRoutes } from '../src/host/routes.js'
import { createResolver } from '../src/host/resolver.js'
import { readPersona } from '../src/host/persona-store.js'
import { installPersonaHook } from '../src/host/hook.js'
import { mirrorPath, verifyConfigMirror } from '../src/host/config-mirror.js'
import { Config } from '../src/host/config.js'

const root = join(import.meta.dirname, '..')
let home, oldHome

const saved = []
const editor = { async edit(_entry, fn) { saved.push(fn({})) } }
const config = {
  dsh: { enabled: true, defaultPersona: 'bigfish' },
  bots: {},
  assets: { dir: '', watch: false },
  panel: { allowRemote: false, pollMs: 60000, tab: 'personas' },
}
let handler
let hook
const ctx = {
  fiber: { entry: {} },
  get(name) {
    if (name === 'configEditor') return editor
    if (name === 'whaleMemory') return undefined
    return undefined
  },
}

function post(body, { url = '/persona-hub/api/config', method = 'POST' } = {}) {
  return new Promise((resolve) => {
    const text = JSON.stringify(body)
    const req = {
      url, method, socket: { remoteAddress: '127.0.0.1' },
      headers: { host: '127.0.0.1:3080', origin: 'http://127.0.0.1:3080', 'content-type': 'application/json' },
      async *[Symbol.asyncIterator]() { yield Buffer.from(text) },
    }
    const res = {
      statusCode: 0, body: '', headersSent: false, writableEnded: false,
      setHeader() {},
      end(chunk) { this.writableEnded = true; this.body = String(chunk); resolve({ status: this.statusCode, body: JSON.parse(this.body) }) },
    }
    void handler(req, res)
  })
}

function get(url, headers = { host: '127.0.0.1:3080' }, socket = { remoteAddress: '127.0.0.1' }) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 0, body: '', headersSent: false, writableEnded: false,
      setHeader() {},
      end(chunk) { this.writableEnded = true; this.body = String(chunk); resolve({ status: this.statusCode, body: JSON.parse(this.body) }) },
    }
    void handler({ url, method: 'GET', headers, socket }, res)
  })
}

before(() => {
  oldHome = process.env.DSH_HOME
  home = mkdtempSync(join(tmpdir(), 'persona-audit-'))
  process.env.DSH_HOME = home
  const resolver = createResolver({ config, store: { readPersona } })
  const fakeCtx = {
    ...ctx,
    webServer: { host: '192.168.1.50' },
    effect: (fn) => { const d = fn(); return () => (typeof d === 'function' ? d() : undefined) },
    systemPrompt: { section: () => () => {} },
  }
  hook = installPersonaHook(fakeCtx, { config })
  handler = createRoutes({ config, hook, resolver, ctx: { ...ctx, ...fakeCtx } })
  config.panel = { allowRemote: true, pollMs: 60000, tab: 'personas' }
})

after(() => {
  if (oldHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = oldHome
  rmSync(home, { recursive: true, force: true })
})

test('service version 与 package.json 一致（不再写死 0.5.2）', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.equal(VERSION, pkg.version)
})

test('保存后跨进程镜像是 schema 归一形状：缺省 bot 也带 enabled/platform/channels', async () => {
  const got = await post({ config: { bots: { 90001: { private: { defaultPersona: 'bigfish' } } } } })
  assert.equal(got.status, 200)
  assert.equal(got.body.readBackFailed, undefined, '归一后回读必须一致')
  const mirror = JSON.parse(readFileSync(mirrorPath(), 'utf8'))
  const bot = mirror.bots['90001']
  assert.equal(bot.enabled, true)
  assert.equal(bot.platform, 'qq')
  assert.deepEqual(bot.private, { enabled: true, defaultPersona: 'bigfish', bindings: {} })
  assert.deepEqual(bot.group, { enabled: true, defaultPersona: '', bindings: {} })
  assert.deepEqual(verifyConfigMirror(Config({ dsh: mirror.dsh, bots: mirror.bots })), { ok: true })
})

test('PATCH：缺 bots/dsh 时沿用当前配置，不再 400', async () => {
  const got = await post({ config: { panel: { pollMs: 120000, tab: 'debug' } } })
  assert.equal(got.status, 200)
  assert.equal(config.panel.pollMs, 120000)
  assert.equal(config.dsh.defaultPersona, 'bigfish')
  assert.equal(config.bots['90001'].platform, 'qq')
  assert.equal(saved.at(-1).bots['90001'].platform, 'qq', '写盘补丁也必须是归一形状')
})

test('同一次保存：换资产目录 + 选新目录里的角色（旧实现误拒 invalid_config）', async () => {
  const alt = mkdtempSync(join(tmpdir(), 'persona-alt-'))
  writeFileSync(join(alt, 'zeta.txt'), '泽塔正文\n')
  const got = await post({ config: { dsh: { enabled: true, defaultPersona: 'zeta' }, assets: { dir: alt, watch: false } } })
  assert.equal(got.status, 200)
  assert.equal(config.dsh.defaultPersona, 'zeta')
  assert.equal(config.assets.dir, alt)
  rmSync(alt, { recursive: true, force: true })
})

test('远端 /resolve 不泄 avatar（本地仍保留）', async () => {
  const local = await get('/persona-hub/api/resolve?source=qq&bot_id=90001&chat_type=private')
  assert.equal(local.status, 200)
  assert.equal(local.body.persona.avatar, '', 'bigfish 无 avatar 也该有字段')
  const remote = await get('/persona-hub/api/resolve?source=qq&bot_id=90001&chat_type=private',
    { host: '192.168.1.50:3080', origin: 'http://192.168.1.50:3080' }, { remoteAddress: '192.168.1.50' })
  assert.equal(remote.status, 200)
  assert.equal(remote.body.persona.name, '大肥鱼')
  assert.equal(Object.hasOwn(remote.body.persona, 'avatar'), false, '远端不许外发 avatar（可能是路径/URL）')
})

test('空正文：resolver 返回 null(persona_asset_missing)，hook 不注入空段', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'persona-empty-'))
  writeFileSync(join(dir, 'blank.txt'), '   \n\n')
  const cfg = { ...config, assets: { dir, watch: false }, dsh: { enabled: true, defaultPersona: 'blank' } }
  const resolver = createResolver({ config: cfg, store: { readPersona } })
  const out = resolver.explain({ source: 'dsh' })
  assert.equal(out.persona, null)
  assert.equal(out.reason, 'persona_asset_missing')
  const sections = []
  const hctx = {
    effect: (fn) => { const d = fn(); return () => (typeof d === 'function' ? d() : undefined) },
    get: () => undefined,
    systemPrompt: { section: (def) => { sections.push(def); return () => {} } },
  }
  installPersonaHook(hctx, { config: cfg })
  assert.equal(sections[0].text({}), '')
  rmSync(dir, { recursive: true, force: true })
})
