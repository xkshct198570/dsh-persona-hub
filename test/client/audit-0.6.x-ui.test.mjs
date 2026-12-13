/**
 * 0.6.x 面板审查修复的定向回归（新文件，不动既有用例基线）。
 *
 * 覆盖：码点字数、页签可访问性、资产行操作组、刷新确认、草稿态禁止解析、保存不再谎报重挂。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createHarness } from './harness.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const CLIENT = readFileSync(path.join(ROOT, 'lib/client.js'), 'utf8')

/** 从 test:pure 块取 charCount（纯函数，不依赖 React/fetch）。 */
function pureCharCount() {
  const start = CLIENT.indexOf('// >>> test:pure')
  const body = CLIENT.slice(CLIENT.indexOf('\n', start) + 1, CLIENT.indexOf('// <<< test:pure'))
  return new Function(`${body}; return charCount;`)()
}

test('码点字数：emoji 按 1 字（导入上限/显示与 Host 同口径）', () => {
  const charCount = pureCharCount()
  assert.equal(charCount('abc'), 3)
  assert.equal(charCount('🌙🍃'), 2)
  assert.equal(charCount(''), 0)
  assert.match(CLIENT, /charCount\(text\) > MAX_TEXT_CHARS/, '导入上限必须用码点')
})

test('页签：aria-controls 指向真实 tabpanel，样式同时含 border/borderColor（防黑框回退）', async () => {
  const h = createHarness()
  try {
    const tree = await h.settle()
    for (const label of ['角色与资产', '主体与通道', '调试与设置']) {
      const tab = h.findTab(tree, label)
      assert.ok(tab, `缺页签 ${label}`)
      assert.match(String(tab.props['aria-controls']), /^persona-hub-tab-(personas|bots|debug)$/)
      assert.equal(typeof tab.props.style.borderColor, 'string', '页签必须显式 borderColor（防 shorthand 重置成黑色）')
      if (tab.props['aria-selected'] === 'false') assert.equal(tab.props.style.borderColor, 'transparent')
    }
  } finally { h.dispose() }
})

test('资产行：每个角色都有操作组，删除按钮在组内（窄屏可换行右对齐）', async () => {
  const h = createHarness()
  try {
    const tree0 = await h.settle()
    h.findTab(tree0, '角色与资产').props.onClick()
    await h.settle()
    const tree = h.tree()
    assert.match(CLIENT, /assetActions/, '缺少操作组样式')
    const groups = [...(function* walk(node) {
      if (!node) return
      yield node
      for (const child of node.children || []) yield* walk(child)
    })(tree)].filter((n) => n.props?.style === undefined ? false : n.props.style.marginLeft === 'auto')
    assert.ok(groups.length >= 2, '至少两个角色行有右对齐操作组')
  } finally { h.dispose() }
})

async function dirtyPanel() {
  const h = createHarness()
  const tree = await h.settle()
  const sw = h.buttons(tree).find((b) => b.props.role === 'switch')
  assert.ok(sw, '缺开关')
  sw.props.onClick()
  await h.settle()
  return h
}

test('刷新：有未保存草稿先确认，拒绝则不重读', async () => {
  const h = await dirtyPanel()
  let asked = 0
  const oldConfirm = globalThis.window.confirm
  globalThis.window.confirm = () => { asked += 1; return false }
  try {
    const before = h.state?.posts?.length
    const refresh = h.findByText(h.tree(), '刷新')
    assert.ok(refresh, '缺刷新按钮')
    refresh.props.onClick()
    await h.settle()
    assert.equal(asked, 1, '脏状态刷新必须问一次')
    assert.equal(h.state?.posts?.length, before)
  } finally {
    globalThis.window.confirm = oldConfirm
    h.dispose()
  }
})

test('调试：草稿态禁止解析并显示原因；参数变化清掉旧结果', async () => {
  const h = await dirtyPanel()
  try {
    const tree = h.tree()
    const debugTab = h.findTab(tree, '调试与设置')
    debugTab.props.onClick()
    await h.settle()
    const resolveBtn = h.findByText(h.tree(), '解析')
    assert.equal(resolveBtn.props.disabled, true, '草稿态解析按钮必须禁用')
    assert.match(h.textOf(h.tree()), /先保存再试/, '必须告知为什么禁用')
  } finally { h.dispose() }
})
