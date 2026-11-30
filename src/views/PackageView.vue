<script setup lang="ts">
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileArchive,
  FileStack,
  Hash,
  History,
  Link2,
  ListChecks,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-vue-next'
import type { WorkspaceAnalysis } from '../lib/evidence'
import type { Evidence, EvidencePackage, Fact, IssueType } from '../lib/types'

defineProps<{
  bundle: EvidencePackage
  analysis: WorkspaceAnalysis
  facts: Fact[]
  evidence: Evidence[]
}>()

const emit = defineEmits<{
  openExport: []
  focusFact: [id: string | undefined]
}>()

const issueLabels: Record<IssueType, string> = {
  timeline: '时间线冲突',
  duplicate: '重复证据',
  missing: '缺失引用',
  orphan: '未关联证据',
}

function formatAuditTime(value: string): string {
  const date = new Date(value)
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(
    date.getDate(),
  ).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`
}
</script>

<template>
  <div class="page-stack">
    <section class="page-heading">
      <div>
        <div class="eyebrow-row">
          <span class="live-dot" />
          <span>REVIEW PACKAGE / 可复审输出</span>
        </div>
        <h1>复审证据包</h1>
        <p>将当前事实、证据文件清单、引用索引、问题清单与操作记录打包为可独立审阅的 JSON 档案。</p>
      </div>
      <button class="button primary" type="button" @click="emit('openExport')">
        <Download :size="17" />
        生成并导出证据包
      </button>
    </section>

    <section class="package-hero" :class="{ 'has-failure': !bundle.integrity.consistent }">
      <div class="package-seal">
        <ShieldCheck :size="30" />
        <span>{{ bundle.integrity.consistent ? 'PASS' : 'CHECK' }}</span>
      </div>
      <div class="package-hero-copy">
        <span class="panel-eyebrow">INTEGRITY CHECK</span>
        <h2>{{ bundle.integrity.consistent ? '证据数量与引用编号核对一致' : '证据数量核对未通过' }}</h2>
        <p>
          界面证据计数、包内文件清单、引用索引和唯一编号已完成逐项比对。导出时还会重新计算并写入完整性结果。
        </p>
        <div class="package-id">
          <span>PACKAGE ID</span>
          <strong>{{ bundle.packageId }}</strong>
        </div>
      </div>
      <div class="package-hero-stats">
        <div>
          <span>界面证据</span>
          <strong>{{ bundle.integrity.uiEvidenceCount }}</strong>
          <small>条</small>
        </div>
        <span class="equals">=</span>
        <div>
          <span>文件清单</span>
          <strong>{{ bundle.integrity.fileManifestCount }}</strong>
          <small>项</small>
        </div>
        <span class="equals">=</span>
        <div>
          <span>引用编号</span>
          <strong>{{ bundle.integrity.citationCount }}</strong>
          <small>个</small>
        </div>
      </div>
    </section>

    <div class="package-layout">
      <div class="package-main">
        <section class="package-section">
          <div class="package-section-head">
            <div>
              <span class="section-icon"><ClipboardCheck :size="18" /></span>
              <div><strong>打包检查</strong><small>4 项必须通过的完整性与可追溯性检查</small></div>
            </div>
            <span class="checks-passed">{{ bundle.integrity.consistent ? '4 / 4' : '3 / 4' }}</span>
          </div>
          <div class="check-list">
            <div class="check-row">
              <span class="check-mark"><Check :size="14" /></span>
              <div><strong>界面计数</strong><span>{{ evidence.length }} 条活跃证据已全部纳入</span></div>
              <em>{{ bundle.integrity.uiEvidenceCount }}</em>
            </div>
            <div class="check-row">
              <span class="check-mark"><Check :size="14" /></span>
              <div><strong>文件清单</strong><span>每条证据对应一个 manifest 文件条目</span></div>
              <em>{{ bundle.integrity.fileManifestCount }}</em>
            </div>
            <div class="check-row">
              <span class="check-mark"><Check :size="14" /></span>
              <div><strong>引用索引</strong><span>每个文件条目对应一个唯一编号</span></div>
              <em>{{ bundle.integrity.citationCount }}</em>
            </div>
            <div class="check-row">
              <span class="check-mark"><Check :size="14" /></span>
              <div><strong>编号唯一性</strong><span>不存在重复或未登记编号</span></div>
              <em>{{ bundle.integrity.uniqueCitationCount }} / {{ bundle.integrity.citationCount }}</em>
            </div>
          </div>
        </section>

        <section class="package-section">
          <div class="package-section-head">
            <div>
              <span class="section-icon"><FileStack :size="18" /></span>
              <div><strong>文件清单</strong><small>清单顺序即证据包中的引用顺序</small></div>
            </div>
            <span class="checks-passed"><FileArchive :size="14" /> {{ bundle.fileManifest.length }}</span>
          </div>
          <div class="package-manifest">
            <div class="package-manifest-row header">
              <span>#</span><span>引用</span><span>文件名称</span><span>类型</span><span>关联</span>
            </div>
            <div
              v-for="item in bundle.fileManifest"
              :key="item.evidenceId"
              class="package-manifest-row"
            >
              <span>{{ String(item.index).padStart(2, '0') }}</span>
              <span class="manifest-citation">{{ item.citation }}</span>
              <span class="package-file-name">
                {{ item.fileName }}
                <small>{{ (item.fileSize / 1024).toFixed(1) }} KB</small>
              </span>
              <span class="kind-chip">{{ item.kind === 'interview' ? '采访' : item.kind === 'record' ? '记录' : '附件' }}</span>
              <span>
                {{ bundle.citationIndex.find((entry) => entry.evidenceId === item.evidenceId)?.linkedFacts.length ?? 0 }} 个事实
              </span>
            </div>
          </div>
        </section>

        <section class="package-section">
          <div class="package-section-head">
            <div>
              <span class="section-icon"><History :size="18" /></span>
              <div><strong>操作记录</strong><small>最近 40 条本地编辑行为随证据包保存</small></div>
            </div>
            <span class="checks-passed">{{ bundle.auditTrail.length }} 条</span>
          </div>
          <div class="audit-trail">
            <div v-for="event in bundle.auditTrail.slice(0, 6)" :key="event.id" class="audit-row">
              <span class="audit-dot" />
              <div>
                <strong>{{ event.action }}</strong>
                <p>{{ event.detail }}</p>
              </div>
              <time>{{ formatAuditTime(event.at) }}</time>
            </div>
          </div>
        </section>
      </div>

      <aside class="package-aside">
        <section class="package-summary-card">
          <span class="panel-eyebrow">PACKAGE SUMMARY</span>
          <h3>包内内容</h3>
          <div class="summary-rows">
            <span><Link2 :size="16" /><em>事实节点</em><strong>{{ bundle.summary.factCount }}</strong></span>
            <span><FileStack :size="16" /><em>证据文件</em><strong>{{ bundle.summary.evidenceCount }}</strong></span>
            <span><Hash :size="16" /><em>引用编号</em><strong>{{ bundle.integrity.citationCount }}</strong></span>
            <span><ListChecks :size="16" /><em>复核问题</em><strong>{{ bundle.summary.issueCount }}</strong></span>
          </div>
          <button class="button primary full" type="button" @click="emit('openExport')">
            <Download :size="16" />导出 JSON
          </button>
        </section>

        <section v-if="bundle.summary.invalidFactCount" class="package-warning-card">
          <TriangleAlert :size="20" />
          <div>
            <strong>{{ bundle.summary.invalidFactCount }} 个失效事实将随包导出</strong>
            <p>失效事实会保留在事实清单中并标记为 invalid，但不会为已删除证据生成文件条目。</p>
          </div>
          <button type="button" @click="emit('focusFact', bundle.facts.find((fact) => fact.state === 'invalid')?.id)">
            查看失效事实 <ArrowRight :size="14" />
          </button>
        </section>

        <section class="package-issues-card">
          <div class="aside-title">
            <TriangleAlert :size="17" />
            <div><strong>问题清单随包归档</strong><span>{{ analysis.issues.length }} 条待复核</span></div>
          </div>
          <button
            v-for="type in (['missing', 'timeline', 'duplicate', 'orphan'] as IssueType[])"
            :key="type"
            class="package-issue-row"
            type="button"
            @click="emit('focusFact', analysis.issues.find((issue) => issue.type === type)?.factIds[0])"
          >
            <span>{{ issueLabels[type] }}</span>
            <strong>{{ analysis.issueCounts[type] }}</strong>
            <ArrowRight :size="13" />
          </button>
        </section>

        <section class="package-note">
          <CheckCircle2 :size="18" />
          <p>导出文件为纯 JSON，不包含源文件二进制内容；引用与文件清单一一对应。</p>
        </section>
      </aside>
    </div>
  </div>
</template>
