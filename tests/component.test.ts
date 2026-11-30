import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import App from '../src/App.vue'
import { useReviewStore } from '../src/store/reviewStore'

describe('App 端到端交互（jsdom）', () => {
  beforeEach(() => {
    localStorage.clear()
    useReviewStore().resetAll()
  })

  it('载入示例后渲染条款、添加批注并切换未处理筛选', async () => {
    const wrapper = mount(App)
    const store = useReviewStore()

    expect(wrapper.text()).toContain('导入至少两个连续版本')

    await wrapper
      .findAll('button')
      .find((button) => button.text().includes('先看示例三版本'))!
      .trigger('click')

    expect(store.state.versions).toHaveLength(3)
    expect(wrapper.text()).toContain('红线变更片段')

    await wrapper
      .findAll('button')
      .find((button) => button.text().includes('添加批注'))!
      .trigger('click')

    const textarea = wrapper.find('textarea')
    await textarea.setValue('请补充修订依据。')
    await wrapper
      .findAll('button')
      .find((button) => button.text().includes('保存批注'))!
      .trigger('click')

    expect(store.state.annotations).toHaveLength(1)
    expect(wrapper.text()).toContain('请补充修订依据。')

    await wrapper
      .findAll('button')
      .find((button) => button.text().includes('只看未处理变更'))!
      .trigger('click')
    expect(store.state.onlyUnresolved).toBe(true)
    expect(store.state.annotations).toHaveLength(1)
    expect(wrapper.text()).toContain('请补充修订依据。')

    const tabs = wrapper.findAll('button').filter((button) =>
      button.text().includes('→')
    )
    expect(tabs.length).toBe(2)
  })
})
