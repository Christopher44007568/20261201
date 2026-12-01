<script lang="ts">
  import {
    ClipboardCheck,
    CloudOff,
    FolderInput,
    LayoutDashboard,
    LockKeyhole,
    MapPin,
    SlidersHorizontal,
  } from '@lucide/svelte'
  import type { ViewName } from '../types'

  let {
    active,
    issueCount,
    reviewCount,
    onNavigate,
    onImport,
  }: {
    active: ViewName
    issueCount: number
    reviewCount: number
    onNavigate: (view: ViewName) => void
    onImport: () => void
  } = $props()

  const navigation: Array<{
    id: ViewName
    label: string
    hint: string
    icon: typeof LayoutDashboard
  }> = [
    { id: 'overview', label: '质控工作台', hint: '总览与数据源', icon: LayoutDashboard },
    { id: 'rules', label: '规则与代码本', hint: '优先级与单位', icon: SlidersHorizontal },
    { id: 'review', label: '修复审核', hint: '冲突与高风险', icon: ClipboardCheck },
  ]
</script>

<aside class="sidebar">
  <div class="brand">
    <div class="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 28 28" fill="none">
        <path d="M5 21.5 14 5l9 16.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M8.6 15h10.8M14 5v16.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".62"/>
        <circle cx="14" cy="22" r="2.2" fill="currentColor"/>
      </svg>
    </div>
    <div>
      <div class="brand-name">田调质控台</div>
      <div class="brand-sub">FIELDWORK QC</div>
    </div>
  </div>

  <div class="project-card">
    <div class="project-label">当前项目</div>
    <div class="project-name">云南乡村家庭调查</div>
    <div class="project-meta">
      <MapPin size={12} strokeWidth={1.9} />
      <span>基线轮 · 2026 秋</span>
    </div>
  </div>

  <nav class="nav" aria-label="主导航">
    <div class="nav-label">工作区</div>
    {#each navigation as item}
      <button
        type="button"
        class:nav-active={active === item.id}
        class="nav-item"
        onclick={() => onNavigate(item.id)}
      >
        <item.icon size={18} strokeWidth={1.8} />
        <span class="nav-copy">
          <span class="nav-title">{item.label}</span>
          <span class="nav-hint">{item.hint}</span>
        </span>
        {#if item.id === 'review' && reviewCount > 0}
          <span class="nav-count nav-count-red">{reviewCount}</span>
        {:else if item.id === 'overview' && issueCount > 0}
          <span class="nav-count">{issueCount}</span>
        {/if}
      </button>
    {/each}
    <button type="button" class="nav-item" onclick={onImport}>
      <FolderInput size={18} strokeWidth={1.8} />
      <span class="nav-copy">
        <span class="nav-title">导入问卷</span>
        <span class="nav-hint">CSV · 中 / EN / FR</span>
      </span>
      <span class="plus-mark">+</span>
    </button>
  </nav>

  <div class="sidebar-spacer"></div>

  <div class="local-card">
    <div class="local-icon"><CloudOff size={16} strokeWidth={1.8} /></div>
    <div>
      <div class="local-title">完全本地处理</div>
      <p>数据仅停留在此浏览器。无后端、无模型 API、无云存储。</p>
    </div>
  </div>

  <div class="sidebar-footer">
    <LockKeyhole size={13} strokeWidth={1.9} />
    <span>会话数据不会上传</span>
  </div>
</aside>

<style>
  .sidebar {
    width: 252px;
    flex: 0 0 252px;
    min-height: 100vh;
    position: sticky;
    top: 0;
    align-self: flex-start;
    display: flex;
    flex-direction: column;
    padding: 26px 18px 20px;
    background:
      radial-gradient(circle at 15% 0%, rgba(91, 151, 119, 0.18), transparent 34%),
      #10291f;
    color: #edf4ee;
    border-right: 1px solid rgba(255, 255, 255, 0.07);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 0 8px 25px;
  }

  .brand-mark {
    width: 39px;
    height: 39px;
    border-radius: 11px;
    display: grid;
    place-items: center;
    color: #d9efdc;
    background: linear-gradient(145deg, #2f765a, #194b38);
    border: 1px solid rgba(218, 242, 225, 0.18);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
  }

  .brand-mark svg {
    width: 25px;
    height: 25px;
  }

  .brand-name {
    font-size: 16px;
    font-weight: 650;
    letter-spacing: 0.2px;
  }

  .brand-sub {
    margin-top: 3px;
    font-size: 8.5px;
    font-weight: 650;
    letter-spacing: 1.8px;
    color: rgba(226, 242, 231, 0.48);
  }

  .project-card {
    padding: 14px 15px;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.055);
    border: 1px solid rgba(255, 255, 255, 0.075);
  }

  .project-label {
    font-size: 9.5px;
    letter-spacing: 0.9px;
    text-transform: uppercase;
    color: rgba(226, 242, 231, 0.46);
    font-weight: 600;
  }

  .project-name {
    margin-top: 7px;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
  }

  .project-meta {
    margin-top: 8px;
    display: flex;
    align-items: center;
    gap: 5px;
    color: rgba(226, 242, 231, 0.55);
    font-size: 10.5px;
  }

  .nav {
    margin-top: 26px;
  }

  .nav-label {
    padding: 0 10px 9px;
    font-size: 9.5px;
    font-weight: 650;
    letter-spacing: 1.1px;
    text-transform: uppercase;
    color: rgba(226, 242, 231, 0.36);
  }

  .nav-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 10px;
    margin-bottom: 3px;
    border: 1px solid transparent;
    border-radius: 10px;
    color: rgba(236, 245, 238, 0.68);
    background: transparent;
    cursor: pointer;
    text-align: left;
    transition: 140ms ease;
  }

  .nav-item:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.055);
  }

  .nav-item.nav-active {
    color: #fff;
    background: rgba(232, 246, 235, 0.11);
    border-color: rgba(224, 244, 229, 0.09);
    box-shadow: inset 3px 0 0 #81bd98;
  }

  .nav-copy {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
  }

  .nav-title {
    font-size: 12.5px;
    font-weight: 600;
  }

  .nav-hint {
    font-size: 9.5px;
    color: rgba(226, 242, 231, 0.4);
  }

  .nav-count {
    min-width: 21px;
    height: 19px;
    padding: 0 5px;
    border-radius: 999px;
    display: grid;
    place-items: center;
    font-size: 9.5px;
    font-weight: 700;
    color: #bee0ca;
    background: rgba(137, 198, 158, 0.13);
  }

  .nav-count-red {
    color: #f0bfb7;
    background: rgba(240, 128, 110, 0.16);
  }

  .plus-mark {
    width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    border-radius: 6px;
    color: #b8d8c2;
    border: 1px dashed rgba(194, 226, 203, 0.3);
    font-size: 14px;
  }

  .sidebar-spacer {
    flex: 1;
    min-height: 30px;
  }

  .local-card {
    display: flex;
    gap: 10px;
    padding: 13px 12px;
    border-radius: 11px;
    background: rgba(6, 20, 14, 0.28);
    border: 1px solid rgba(222, 242, 228, 0.08);
  }

  .local-icon {
    width: 28px;
    height: 28px;
    flex: 0 0 28px;
    border-radius: 8px;
    display: grid;
    place-items: center;
    color: #a8d4b6;
    background: rgba(118, 180, 140, 0.12);
  }

  .local-title {
    font-size: 11px;
    font-weight: 650;
    color: #e1eee5;
  }

  .local-card p {
    margin-top: 4px;
    color: rgba(220, 238, 226, 0.46);
    font-size: 9.5px;
    line-height: 1.55;
  }

  .sidebar-footer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding-top: 15px;
    color: rgba(219, 237, 225, 0.34);
    font-size: 9.5px;
  }
</style>
