import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import App from './App.vue'

async function loadSampleApp() {
  const wrapper = mount(App)
  const buttons = wrapper.findAll('button')
  await buttons.find((b) => b.text() === '加载示例')!.trigger('click')
  return wrapper
}

describe('App 冒烟测试', () => {
  it('加载示例后分别报告章节重复与模板未使用项', async () => {
    const wrapper = await loadSampleApp()
    const text = wrapper.text()
    expect(text).toContain('章节重复')
    expect(text).toContain('研究内容-修改版')
    expect(text).toContain('模板未使用项')
    expect(text).toContain('合作单位协议')
    expect(text).not.toContain('缺少必填章节')
  })

  it('预览包含目录、脚注与总字数', async () => {
    const wrapper = await loadSampleApp()
    const previewTab = wrapper.findAll('button').find((b) => b.text() === '完整预览')!
    await previewTab.trigger('click')
    const text = wrapper.text()
    expect(text).toContain('目录')
    expect(text).toContain('总字数')
    expect(wrapper.find('.toc').exists()).toBe(true)
    expect(wrapper.find('.markdown-body').html()).toContain('id="sec-1"')
  })

  it('调整顺序后目录同步更新', async () => {
    const wrapper = await loadSampleApp()
    const tocBefore = () =>
      wrapper.findAll('.toc a.toc-level-1').map((a) => a.text())
    await wrapper.findAll('button').find((b) => b.text() === '完整预览')!.trigger('click')
    expect(tocBefore()[0]).toBe('国家自然科学基金申请书')
    expect(tocBefore()[1]).toBe('立项依据')

    // 将第一个槽位「立项依据」下移
    const downButtons = wrapper.findAll('.slot-order button[title="下移"]')
    await downButtons[0].trigger('click')
    const tocAfter = wrapper.findAll('.toc a.toc-level-1').map((a) => a.text())
    expect(tocAfter[1]).toBe('研究内容')
    expect(tocAfter[2]).toBe('立项依据')
  })
})
