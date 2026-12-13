/**
 * Config 归一（dsh / bots / assets / panel）：schema 默认值与业务判据的唯一实现处。
 *
 * 为什么单独一层：路由只做门禁与端点装配；"面板提交的字段怎么变成可落盘/可运行的值"
 * 属于配置域，集中在本次保存的同一处判定，运行态、写盘补丁、跨进程镜像才不会各算一套。
 * 依赖方向：routes.js → 本模块 → config.js / persona-store.js / config-values.js；本模块不 import 路由。
 */
import { Config, KEY_RE, BOT_ID_RE } from './config.js'
import { readPersona } from './persona-store.js'
import { isEnabled } from './config-values.js'

export const PANEL_TABS = ['personas', 'bots', 'debug']
export const POLL_MIN = 5000
export const POLL_MAX = 600000

const log = (line) => { try { console.log(line) } catch { /* noop */ } }

/** @param {unknown} v @returns {boolean} */
export function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

/** 结构化克隆；含不可克隆值（Ref 等）时退回 JSON。镜像/响应都用它，避免把 Ref 露出去。 */
export function clonePlain(value) {
  try { return structuredClone(value) } catch { return JSON.parse(JSON.stringify(value)) }
}

/**
 * dsh 组：缺字段沿用当前值；非空 defaultPersona 必须是合法 key 且资产真实可读
 * （不允许把永远读不到资产的死配置落库；面板标红之外，保存入口自己先拒）。
 *
 * @param {unknown} next 提交的 dsh 组
 * @param {any} current 当前运行态 dsh
 * @param {any} cfg 用于资产解析的配置（调用方可传入已换 assets.dir 的候选配置）
 * @returns {{enabled: boolean, defaultPersona: string} | null}
 */
export function normalizeDsh(next, current, cfg) {
  if (!isPlainObject(next)) return null
  const enabled = next.enabled === undefined ? isEnabled(current?.enabled) : next.enabled
  if (typeof enabled !== 'boolean') return null
  const defaultPersona = next.defaultPersona === undefined
    ? String(current?.defaultPersona || '')
    : next.defaultPersona
  if (typeof defaultPersona !== 'string' || Array.from(defaultPersona).length > 128) return null
  if (defaultPersona) {
    if (!KEY_RE.test(defaultPersona)) return null
    if (!readPersona(cfg, defaultPersona).ok) {
      log(`[persona-hub] config rejected: dsh.defaultPersona asset missing key=${defaultPersona}`)
      return null
    }
  }
  return { enabled, defaultPersona }
}

/**
 * @param {unknown} next @param {any} current
 * @returns {{dir: string, watch: boolean} | null}
 */
export function normalizeAssets(next, current) {
  if (!isPlainObject(next)) return null
  const dir = next.dir === undefined ? String(current?.dir || '') : next.dir
  if (typeof dir !== 'string' || dir.length > 4096) return null
  const watch = next.watch === undefined ? current?.watch !== false : next.watch
  if (typeof watch !== 'boolean') return null
  return { dir: dir.trim(), watch }
}

/**
 * @param {unknown} next @param {any} current
 * @returns {{allowRemote: boolean, pollMs: number, tab: string} | null}
 */
export function normalizePanel(next, current) {
  if (!isPlainObject(next)) return null
  const allowRemote = next.allowRemote === undefined ? current?.allowRemote === true : next.allowRemote
  if (typeof allowRemote !== 'boolean') return null
  const pollMs = next.pollMs === undefined ? Number(current?.pollMs) || 60000 : next.pollMs
  if (!Number.isInteger(pollMs) || pollMs < POLL_MIN || pollMs > POLL_MAX) return null
  const tab = next.tab === undefined ? String(current?.tab || 'personas') : next.tab
  if (typeof tab !== 'string' || !PANEL_TABS.includes(tab)) return null
  return { allowRemote, pollMs, tab }
}

/**
 * bots 组的唯一归一口径：先按业务规则校验 key/平台/绑定值，再交给 Config schema 补齐默认值
 * （enabled/platform/private/group/bindings）。运行态、写盘补丁、跨进程镜像三处必须是同一形状：
 * 实测旧实现把「未补默认值」的原始对象写镜像，重启后 platform 变 qq，路由结果随之改变。
 *
 * @param {unknown} bots
 * @returns {Record<string, any> | null} 归一后的 bots；非法返回 null
 */
export function normalizeBots(bots) {
  if (!isValidBots(bots)) return null
  try {
    const out = clonePlain(Config({ bots }).bots)
    // 平台名两侧空白不参与匹配：面板输入框不 trim，保存时就归一，避免永远 platform_mismatch。
    for (const bot of Object.values(out)) bot.platform = String(bot.platform || '').trim()
    return out
  } catch { return null }
}

/**
 * bots 结构校验（schema 之外仍要自己判的：通道默认角色必须是合法 key）。
 * 通道/字段缺省交给 schema 补默认值，因此只有"出现但类型错"才拒绝。
 * @param {unknown} bots @returns {boolean}
 */
export function isValidBots(bots) {
  if (!isPlainObject(bots)) return false
  for (const [id, bot] of Object.entries(bots)) {
    if (!BOT_ID_RE.test(id)) return false
    if (!isPlainObject(bot)) return false
    if (bot.enabled !== undefined && typeof bot.enabled !== 'boolean') return false
    if (bot.platform !== undefined) {
      if (typeof bot.platform !== 'string') return false
      const platform = bot.platform.trim()
      if (!platform || platform.toLowerCase() === 'dsh') return false
    }
    for (const ch of ['private', 'group']) {
      const c = bot[ch]
      if (c === undefined) continue
      if (!isPlainObject(c)) return false
      if (c.enabled !== undefined && typeof c.enabled !== 'boolean') return false
      if (c.defaultPersona !== undefined && typeof c.defaultPersona !== 'string') return false
      if (c.defaultPersona && !KEY_RE.test(c.defaultPersona)) return false
      if (c.bindings !== undefined) {
        if (!isPlainObject(c.bindings)) return false
        for (const [target, key] of Object.entries(c.bindings)) {
          if (!target || target.length > 128) return false
          if (typeof key !== 'string' || !KEY_RE.test(key)) return false
        }
      }
    }
  }
  return true
}
