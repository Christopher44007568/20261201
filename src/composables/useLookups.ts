import { computed } from 'vue'
import { useStore } from '../store/useStore'

export function useLookups() {
  const { state } = useStore()

  const categoryMap = computed(() => {
    const map = new Map<string, { name: string; color: string }>()
    for (const category of state.categories) {
      map.set(category.id, { name: category.name, color: category.color })
    }
    return map
  })

  const ruleMap = computed(() => new Map(state.rules.map((rule) => [rule.id, rule])))

  function categoryName(id: string): string {
    return categoryMap.value.get(id)?.name ?? '已删除分类'
  }

  function categoryColor(id: string): string {
    return categoryMap.value.get(id)?.color ?? '#94a3b8'
  }

  function recordTitle(id: string): string {
    return state.records.find((record) => record.id === id)?.title ?? id
  }

  return { categoryMap, ruleMap, categoryName, categoryColor, recordTitle }
}
