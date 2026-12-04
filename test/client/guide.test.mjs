import test from 'node:test'
import assert from 'node:assert/strict'
import { createHarness } from './harness.mjs'

test('首访引导：三步卡与页签叙事出现，点「知道了」后隐藏', async () => {
  const h = createHarness()
  try {
    await h.settle()
    let text = h.textOf(h.tree())
    assert.ok(text.includes('第一次用？按这三步走'), '首访引导标题缺失')
    assert.ok(text.includes('在「主体与通道」添加一个主体'), '引导第二步缺失')
    assert.ok(text.includes('主体与通道：给每个 bot'), '页签叙事缺失')
    h.findByText(h.tree(), '知道了').props.onClick()
    await h.settle()
    text = h.textOf(h.tree())
    assert.ok(!text.includes('第一次用？按这三步走'), '点「知道了」后引导应隐藏')
  } finally {
    h.dispose()
  }
})
