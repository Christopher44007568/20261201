<script lang="ts">
  import { tick, untrack } from "svelte";
  import Icon from "../lib/Icon.svelte";
  import { buildDisplayModel } from "../lib/diff";
  import { getDocumentStats } from "../lib/sample-document";
  import type {
    PolicyDocument,
    Side,
    WorkspaceUIState,
  } from "../lib/types";
  import EditorPane from "./EditorPane.svelte";

  interface Props {
    document: PolicyDocument;
    initialUI: WorkspaceUIState;
    savedAt: string;
    saveState: "saved" | "saving" | "error";
    onupdate: (pairId: string, side: Side, text: string) => void;
    onui: (ui: WorkspaceUIState, persist: boolean) => void;
    onclose: () => void;
  }

  let {
    document,
    initialUI,
    savedAt,
    saveState,
    onupdate,
    onui,
    onclose,
  }: Props = $props();

  const initial = untrack(() => ({
    syncScroll: initialUI.syncScroll,
    foldSame: initialUI.foldSame,
    diffOnly: initialUI.diffOnly,
    leftScroll: initialUI.leftScroll,
    rightScroll: initialUI.rightScroll,
    revealedFolds: [...initialUI.revealedFolds],
  }));
  const initialSectionId = untrack(() => document.sections[0]?.id ?? "");

  let syncScroll = $state(initial.syncScroll);
  let foldSame = $state(initial.foldSame);
  let diffOnly = $state(initial.diffOnly);
  let leftScroll = $state(initial.leftScroll);
  let rightScroll = $state(initial.rightScroll);
  let revealedFolds = $state(new Set(initial.revealedFolds));
  let activeRowId = $state<string | null>(null);
  let activeSectionId = $state(initialSectionId);
  let jumpValue = $state("");
  let searchValue = $state("");
  let toast = $state("");
  let externalScroll = $state<{ top: number; nonce: number } | null>(null);
  let scrollNonce = 0;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  const stats = $derived(getDocumentStats(document));
  const display = $derived(
    buildDisplayModel(document.paragraphs, {
      foldSame,
      diffOnly,
      revealedFolds,
    }),
  );
  const sectionChanges = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const pair of document.paragraphs) {
      if (pair.left !== pair.right) {
        counts.set(pair.sectionId, (counts.get(pair.sectionId) ?? 0) + 1);
      }
    }
    return counts;
  });

  function currentUI(): WorkspaceUIState {
    return {
      syncScroll,
      foldSame,
      diffOnly,
      leftScroll,
      rightScroll,
      revealedFolds: [...revealedFolds],
    };
  }

  function notifyUI(persist = false) {
    onui(currentUI(), persist);
  }

  function showToast(message: string) {
    toast = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast = "";
    }, 2600);
  }

  function scrollBoth(top: number) {
    const bounded = Math.max(0, top);
    leftScroll = bounded;
    rightScroll = bounded;
    externalScroll = { top: bounded, nonce: ++scrollNonce };
  }

  function handleScroll(side: Side, top: number) {
    if (side === "left") leftScroll = top;
    else rightScroll = top;
    if (syncScroll) scrollBoth(top);
    notifyUI(false);
  }

  function toggleSync() {
    syncScroll = !syncScroll;
    if (syncScroll) scrollBoth(leftScroll);
    notifyUI(true);
    showToast(syncScroll ? "双栏滚动已同步" : "双栏滚动已独立");
  }

  function toggleFold() {
    foldSame = !foldSame;
    notifyUI(true);
    showToast(foldSame ? "相同段落已折叠" : "已显示相同段落");
  }

  function toggleDiffOnly() {
    diffOnly = !diffOnly;
    notifyUI(true);
    showToast(diffOnly ? "正在仅显示差异段落" : "已恢复完整对照");
  }

  function revealFold(foldId: string) {
    revealedFolds = new Set([...revealedFolds, foldId]);
    notifyUI(true);
  }

  function revealAll() {
    revealedFolds = new Set(display.foldGroups.map((group) => group.id));
    notifyUI(true);
    showToast("已展开全部相同段落");
  }

  async function jumpToPair(pairIndex: number, announce = true) {
    const pair = document.paragraphs[pairIndex];
    if (!pair) {
      showToast(`请输入 1–${document.paragraphs.length} 之间的段号`);
      return;
    }

    const fold = display.foldGroups.find(
      (group) => pairIndex >= group.start && pairIndex <= group.end,
    );
    if (fold) {
      revealedFolds = new Set([...revealedFolds, fold.id]);
      await tick();
    }

    const row = display.rows.find(
      (candidate) =>
        candidate.kind === "pair" && candidate.pairIndex === pairIndex,
    );
    activeRowId = pair.id;
    activeSectionId = pair.sectionId;
    scrollBoth(Math.max(0, (row?.top ?? 0) - 8));
    notifyUI(true);
    if (announce) showToast(`已定位到第 ${(pairIndex + 1).toLocaleString()} 段`);
  }

  function submitJump(event: SubmitEvent) {
    event.preventDefault();
    const value = Number.parseInt(jumpValue.replace(/[^\d]/g, ""), 10);
    if (!Number.isFinite(value)) {
      showToast("请输入有效段号");
      return;
    }
    void jumpToPair(value - 1);
  }

  function submitSearch(event: SubmitEvent) {
    event.preventDefault();
    const query = searchValue.trim();
    if (!query) return;
    const index = document.paragraphs.findIndex(
      (pair) => pair.left.includes(query) || pair.right.includes(query),
    );
    if (index < 0) {
      showToast(`未找到“${query}”`);
      return;
    }
    jumpValue = String(index + 1);
    void jumpToPair(index);
  }

  function jumpSection(sectionId: string) {
    const section = document.sections.find((item) => item.id === sectionId);
    if (!section) return;
    activeSectionId = section.id;
    void jumpToPair(section.start, false);
    showToast(`已跳转至${section.shortTitle}`);
  }

  function updateParagraph(pairId: string, side: Side, text: string) {
    activeRowId = pairId;
    onupdate(pairId, side, text);
  }

  function handleClose() {
    notifyUI(true);
    onclose();
  }

  function formatSavedTime(value: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "刚刚";
    return date.toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
</script>

<div class="compare-app">
  <header class="topbar">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <span></span>
        <span></span>
      </div>
      <div class="brand-copy">
        <strong>衡文</strong>
        <span>政策对照台</span>
      </div>
    </div>
    <div class="topbar-rule"></div>
    <div class="breadcrumb">
      <span>规范性文件</span>
      <Icon name="chevron-right" size={13} />
      <strong>{document.title}</strong>
      <span class="revision-pill">{document.subtitle}</span>
    </div>
    <div class="topbar-actions">
      <div class="save-state" class:saving={saveState === "saving"} class:error={saveState === "error"}>
        {#if saveState === "saving"}
          <span class="saving-dot"></span>
          正在保存
        {:else if saveState === "error"}
          <span class="saving-dot"></span>
          保存失败
        {:else}
          <Icon name="check" size={13} />
          已保存 {formatSavedTime(savedAt)}
        {/if}
      </div>
      <button type="button" class="close-button" onclick={handleClose}>
        <Icon name="close" size={15} />
        关闭文档
      </button>
    </div>
  </header>

  <div class="workspace">
    <aside class="navigator">
      <div class="nav-heading">
        <div>
          <span class="eyebrow">DOCUMENT NAVIGATOR</span>
          <h2>文档导航</h2>
        </div>
        <span class="local-badge">
          <span></span>
          本地
        </span>
      </div>

      <form class="jump-card" onsubmit={submitJump}>
        <label for="paragraph-jump">段落定位</label>
        <div class="jump-input">
          <span>#</span>
          <input
            id="paragraph-jump"
            bind:value={jumpValue}
            inputmode="numeric"
            placeholder="输入段号"
            autocomplete="off"
          />
          <button type="submit" aria-label="跳转到段落">
            <Icon name="arrow-right" size={15} />
          </button>
        </div>
        <span class="jump-range">1–{stats.paragraphs.toLocaleString()} 段 · 回车定位</span>
      </form>

      <form class="search-box" onsubmit={submitSearch}>
        <Icon name="search" size={15} />
        <input bind:value={searchValue} placeholder="检索全文关键词" aria-label="检索全文" />
        {#if searchValue}
          <button
            type="button"
            class="clear-search"
            onclick={() => (searchValue = "")}
            aria-label="清空检索"
          >
            <Icon name="close" size={12} />
          </button>
        {:else}
          <kbd>↵</kbd>
        {/if}
      </form>

      <div class="outline-title">
        <span>章节目录</span>
        <span>{document.sections.length}</span>
      </div>

      <nav class="section-list" aria-label="章节目录">
        {#each document.sections as section, index (section.id)}
          <button
            type="button"
            class="section-item"
            class:active={activeSectionId === section.id}
            onclick={() => jumpSection(section.id)}
          >
            <span class="section-index">{String(index + 1).padStart(2, "0")}</span>
            <span class="section-copy">
              <strong>{section.shortTitle}</strong>
              <span>第 {section.start + 1}–{section.end + 1} 段</span>
            </span>
            <span class="section-diff" class:zero={(sectionChanges.get(section.id) ?? 0) === 0}>
              {sectionChanges.get(section.id) ?? 0}
            </span>
          </button>
        {/each}
      </nav>

      <div class="local-note">
        <div class="local-icon">
          <Icon name="shield" size={16} />
        </div>
        <div>
          <strong>仅存于此浏览器</strong>
          <span>不连接云端、账号或模型服务</span>
        </div>
      </div>
    </aside>

    <main class="document-stage">
      <header class="stage-heading">
        <div class="title-block">
          <div class="eyebrow">POLICY TEXT · VERSION COMPARISON</div>
          <div class="title-line">
            <h1>{document.title}</h1>
            <span>{document.subtitle}</span>
          </div>
          <div class="doc-meta">
            <span>{document.documentNo}</span>
            <span class="meta-dot"></span>
            <span>{stats.paragraphs.toLocaleString()} 段</span>
            <span class="meta-dot"></span>
            <span>双版约 {Math.round(stats.totalChars / 10_000)} 万字</span>
          </div>
        </div>

        <div class="stage-controls">
          <button
            type="button"
            class="control-button sync-button"
            class:active={syncScroll}
            onclick={toggleSync}
            aria-pressed={syncScroll}
          >
            <Icon name="link" size={15} />
            <span>同步滚动</span>
            <span class="switch-track" class:on={syncScroll}><span></span></span>
          </button>
          <span class="control-rule"></span>
          <button
            type="button"
            class="control-button"
            class:active={foldSame}
            onclick={toggleFold}
            aria-pressed={foldSame}
          >
            <Icon name="layers" size={15} />
            折叠同文
          </button>
          <button
            type="button"
            class="control-button"
            class:active={diffOnly}
            onclick={toggleDiffOnly}
            aria-pressed={diffOnly}
          >
            <Icon name="filter" size={15} />
            仅看差异
          </button>
          {#if display.foldGroups.length > 0 && !diffOnly}
            <button type="button" class="text-button" onclick={revealAll}>全部展开</button>
          {/if}
        </div>
      </header>

      <div class="legend-row">
        <span><i class="legend-swatch left"></i>现行文本</span>
        <span><i class="legend-swatch right"></i>修订内容</span>
        <span class="legend-note">
          共发现 <strong>{stats.changed.toLocaleString()}</strong> 处差异
        </span>
        <span class="dblclick-tip"><Icon name="keyboard" size={13} />双击段落可编辑正文</span>
      </div>

      <div class="compare-grid">
        <EditorPane
          side="left"
          label={document.leftLabel}
          date={document.leftDate}
          rows={display.rows}
          totalHeight={display.totalHeight}
          changedCount={stats.changed}
          initialScroll={leftScroll}
          activeRowId={activeRowId}
          {externalScroll}
          onscroll={handleScroll}
          onupdate={updateParagraph}
          onactive={(pairId) => {
            activeRowId = pairId;
          }}
          onfold={revealFold}
        />
        <EditorPane
          side="right"
          label={document.rightLabel}
          date={document.rightDate}
          rows={display.rows}
          totalHeight={display.totalHeight}
          changedCount={stats.changed}
          initialScroll={rightScroll}
          activeRowId={activeRowId}
          {externalScroll}
          onscroll={handleScroll}
          onupdate={updateParagraph}
          onactive={(pairId) => {
            activeRowId = pairId;
          }}
          onfold={revealFold}
        />
      </div>

      <footer class="statusbar">
        <div class="status-left">
          <span class="status-dot"></span>
          <strong>本地自动保存</strong>
          <span>每次输入立即写入完整段落模型</span>
        </div>
        <div class="status-center">
          <span>折叠 {display.foldGroups.length} 组</span>
          <span class="status-divider"></span>
          <span>{diffOnly ? "差异视图" : "完整视图"}</span>
        </div>
        <div class="status-right">
          <Icon name="database" size={13} />
          {stats.leftChars.toLocaleString()} / {stats.rightChars.toLocaleString()} 字符
        </div>
      </footer>
    </main>
  </div>

  {#if toast}
    <div class="toast" role="status">
      <Icon name="check" size={14} />
      {toast}
    </div>
  {/if}
</div>

<style>
  .compare-app {
    display: flex;
    height: 100vh;
    min-height: 620px;
    flex-direction: column;
    overflow: hidden;
    color: var(--ink);
    background: var(--bg);
  }

  .topbar {
    position: relative;
    z-index: 10;
    display: flex;
    min-height: 62px;
    flex: 0 0 auto;
    align-items: center;
    gap: 22px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    padding: 0 24px;
    color: #eff3ec;
    background:
      radial-gradient(circle at 18% -80%, rgba(195, 153, 83, 0.24), transparent 34%),
      #102e2a;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    white-space: nowrap;
  }

  .brand-mark {
    position: relative;
    width: 30px;
    height: 30px;
    border: 1px solid rgba(236, 217, 179, 0.55);
    border-radius: 7px;
    transform: rotate(45deg);
  }

  .brand-mark span {
    position: absolute;
    background: #dec08a;
  }

  .brand-mark span:first-child {
    top: 6px;
    bottom: 6px;
    left: 14px;
    width: 1px;
  }

  .brand-mark span:last-child {
    top: 14px;
    right: 6px;
    left: 6px;
    height: 1px;
  }

  .brand-copy {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  .brand-copy strong {
    font-family: var(--font-document);
    font-size: 19px;
    font-weight: 700;
    letter-spacing: 0.13em;
  }

  .brand-copy span {
    color: rgba(239, 243, 236, 0.56);
    font-size: 10px;
    letter-spacing: 0.12em;
  }

  .topbar-rule {
    width: 1px;
    height: 22px;
    background: rgba(255, 255, 255, 0.13);
  }

  .breadcrumb {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 9px;
    color: rgba(239, 243, 236, 0.55);
    font-size: 11px;
    white-space: nowrap;
  }

  .breadcrumb strong {
    overflow: hidden;
    color: rgba(255, 255, 255, 0.9);
    font-weight: 500;
    text-overflow: ellipsis;
  }

  .revision-pill {
    border: 1px solid rgba(222, 192, 138, 0.28);
    border-radius: 20px;
    padding: 2px 8px;
    color: #e1c792;
    background: rgba(222, 192, 138, 0.08);
    font-size: 9px;
  }

  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-left: auto;
  }

  .save-state {
    display: flex;
    align-items: center;
    gap: 6px;
    color: rgba(226, 235, 223, 0.6);
    font-size: 10px;
    white-space: nowrap;
  }

  .save-state.error {
    color: #f0a494;
  }

  .saving-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #d2b374;
    animation: pulse 1s ease-in-out infinite;
  }

  .close-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid rgba(255, 255, 255, 0.17);
    border-radius: 6px;
    padding: 7px 11px;
    color: rgba(255, 255, 255, 0.78);
    background: rgba(255, 255, 255, 0.035);
    font-family: var(--font-ui);
    font-size: 10.5px;
    cursor: pointer;
    transition: background 130ms ease, border-color 130ms ease;
  }

  .close-button:hover {
    border-color: rgba(255, 255, 255, 0.3);
    background: rgba(255, 255, 255, 0.08);
  }

  .workspace {
    display: flex;
    min-height: 0;
    flex: 1;
  }

  .navigator {
    display: flex;
    width: 242px;
    min-width: 242px;
    flex-direction: column;
    overflow: hidden;
    border-right: 1px solid var(--line);
    background: rgba(248, 248, 243, 0.86);
  }

  .nav-heading {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 20px 18px 14px;
  }

  .eyebrow {
    color: #929a91;
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.13em;
  }

  .nav-heading h2 {
    margin: 3px 0 0;
    font-family: var(--font-document);
    font-size: 17px;
    font-weight: 600;
    letter-spacing: 0.03em;
  }

  .local-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border: 1px solid #dce1d8;
    border-radius: 20px;
    padding: 3px 7px;
    color: #7d877c;
    background: #fbfbf7;
    font-size: 8px;
  }

  .local-badge span {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #4b9a80;
    box-shadow: 0 0 0 2px rgba(75, 154, 128, 0.14);
  }

  .jump-card {
    margin: 0 14px 10px;
    border: 1px solid #e0e3db;
    border-radius: 9px;
    padding: 10px;
    background: #fdfdf9;
  }

  .jump-card label {
    display: block;
    margin-bottom: 6px;
    color: #818a80;
    font-size: 9px;
    letter-spacing: 0.04em;
  }

  .jump-input {
    display: flex;
    height: 31px;
    align-items: center;
    overflow: hidden;
    border: 1px solid #d7dcd3;
    border-radius: 5px;
    background: #fff;
  }

  .jump-input > span {
    padding-left: 9px;
    color: #b1b7ae;
    font-family: var(--font-mono);
    font-size: 11px;
  }

  .jump-input input {
    min-width: 0;
    flex: 1;
    border: 0;
    outline: 0;
    padding: 0 6px;
    color: var(--ink);
    background: transparent;
    font-family: var(--font-ui);
    font-size: 11px;
  }

  .jump-input input::placeholder {
    color: #b6bcb3;
  }

  .jump-input button {
    display: grid;
    width: 30px;
    height: 100%;
    flex: 0 0 auto;
    place-items: center;
    border: 0;
    color: #f3f4ef;
    background: #245e53;
    cursor: pointer;
  }

  .jump-range {
    display: block;
    margin-top: 6px;
    color: #a0a79e;
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .search-box {
    display: flex;
    height: 32px;
    align-items: center;
    gap: 7px;
    margin: 0 14px 15px;
    border-bottom: 1px solid #dde1d9;
    padding: 0 3px;
    color: #929a90;
  }

  .search-box input {
    min-width: 0;
    flex: 1;
    border: 0;
    outline: 0;
    color: var(--ink);
    background: transparent;
    font-family: var(--font-ui);
    font-size: 10.5px;
  }

  .search-box input::placeholder {
    color: #aeb4ab;
  }

  .search-box kbd {
    border: 1px solid #dfe2da;
    border-radius: 3px;
    padding: 1px 4px;
    color: #a5aba2;
    background: #fafaf6;
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .clear-search {
    display: grid;
    place-items: center;
    border: 0;
    padding: 3px;
    color: #929a90;
    background: transparent;
    cursor: pointer;
  }

  .outline-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 18px 7px;
    color: #8c948a;
    font-size: 9px;
    letter-spacing: 0.08em;
  }

  .outline-title span:last-child {
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .section-list {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    padding: 0 8px;
    scrollbar-width: none;
  }

  .section-list::-webkit-scrollbar {
    display: none;
  }

  .section-item {
    position: relative;
    display: flex;
    width: 100%;
    align-items: center;
    gap: 9px;
    border: 0;
    border-radius: 6px;
    padding: 7px 9px;
    color: #737d72;
    background: transparent;
    text-align: left;
    cursor: pointer;
    transition: background 120ms ease, color 120ms ease;
  }

  .section-item:hover {
    background: #f0f2ec;
  }

  .section-item.active {
    color: #164f46;
    background: #e8eeea;
  }

  .section-item.active::before {
    position: absolute;
    top: 8px;
    bottom: 8px;
    left: 0;
    width: 2px;
    border-radius: 3px;
    background: #2a7567;
    content: "";
  }

  .section-index {
    flex: 0 0 auto;
    color: #a0a89e;
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .section-copy {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 1px;
  }

  .section-copy strong {
    overflow: hidden;
    font-size: 10.5px;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .section-copy span {
    color: #a5aca1;
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .section-diff {
    min-width: 16px;
    color: #b47d2f;
    font-family: var(--font-mono);
    font-size: 8px;
    text-align: right;
  }

  .section-diff.zero {
    color: #c0c5bc;
  }

  .local-note {
    display: flex;
    align-items: center;
    gap: 9px;
    margin: 10px 13px 14px;
    border-top: 1px solid #e2e5dd;
    padding-top: 13px;
  }

  .local-icon {
    display: grid;
    width: 29px;
    height: 29px;
    flex: 0 0 auto;
    place-items: center;
    border-radius: 7px;
    color: #3d7669;
    background: #e9efea;
  }

  .local-note div:last-child {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .local-note strong {
    color: #647065;
    font-size: 9px;
    font-weight: 600;
  }

  .local-note span {
    color: #9da49a;
    font-size: 7.5px;
  }

  .document-stage {
    display: flex;
    min-width: 0;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    padding: 0 16px;
  }

  .stage-heading {
    display: flex;
    min-height: 91px;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 22px;
    padding: 12px 2px 6px;
  }

  .title-line {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-top: 2px;
  }

  .title-line h1 {
    margin: 0;
    font-family: var(--font-document);
    font-size: clamp(21px, 2vw, 27px);
    font-weight: 600;
    letter-spacing: 0.025em;
  }

  .title-line > span {
    border-radius: 3px;
    padding: 2px 7px;
    color: #7d6a48;
    background: #eee8da;
    font-size: 9px;
    letter-spacing: 0.05em;
  }

  .doc-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    color: #8c958a;
    font-family: var(--font-mono);
    font-size: 8.5px;
  }

  .meta-dot {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: #b7bdb4;
  }

  .stage-controls {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 4px;
    border: 1px solid #dce0d8;
    border-radius: 9px;
    padding: 4px;
    background: rgba(250, 250, 246, 0.8);
    box-shadow: 0 4px 16px rgba(28, 48, 43, 0.03);
  }

  .control-button {
    display: inline-flex;
    height: 29px;
    align-items: center;
    gap: 6px;
    border: 0;
    border-radius: 5px;
    padding: 0 9px;
    color: #7d867c;
    background: transparent;
    font-family: var(--font-ui);
    font-size: 9.5px;
    cursor: pointer;
    transition: color 120ms ease, background 120ms ease;
  }

  .control-button:hover {
    color: #294f47;
    background: #f0f3ed;
  }

  .control-button.active {
    color: #1c5a4e;
    background: #e7eeea;
  }

  .control-rule {
    width: 1px;
    height: 16px;
    background: #dfe3db;
  }

  .switch-track {
    position: relative;
    width: 22px;
    height: 12px;
    margin-left: 2px;
    border-radius: 12px;
    background: #cfd5cc;
    transition: background 150ms ease;
  }

  .switch-track span {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #fff;
    transition: transform 150ms ease;
  }

  .switch-track.on {
    background: #2c7c6d;
  }

  .switch-track.on span {
    transform: translateX(10px);
  }

  .text-button {
    border: 0;
    padding: 0 6px;
    color: #8a9288;
    background: transparent;
    font-family: var(--font-ui);
    font-size: 8.5px;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .legend-row {
    display: flex;
    height: 28px;
    flex: 0 0 auto;
    align-items: center;
    gap: 14px;
    padding: 0 3px;
    color: #8d958b;
    font-size: 8.5px;
  }

  .legend-row > span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .legend-swatch {
    width: 11px;
    height: 7px;
    border-radius: 2px;
    background: rgba(201, 138, 51, 0.25);
  }

  .legend-swatch.right {
    background: rgba(23, 125, 108, 0.23);
  }

  .legend-note {
    margin-left: 4px;
    color: #a1a89e;
  }

  .legend-note strong {
    color: #7e652f;
    font-family: var(--font-mono);
    font-size: 9px;
  }

  .dblclick-tip {
    margin-left: auto;
    color: #a0a79d;
  }

  .compare-grid {
    display: grid;
    min-height: 0;
    flex: 1;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 10px;
  }

  .statusbar {
    display: flex;
    min-height: 34px;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    color: #8f978c;
    font-size: 8.5px;
  }

  .status-left,
  .status-center,
  .status-right {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .status-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #46937f;
    box-shadow: 0 0 0 3px rgba(70, 147, 127, 0.1);
  }

  .status-left strong {
    color: #667367;
    font-weight: 500;
  }

  .status-divider {
    width: 1px;
    height: 10px;
    background: #d8ddd4;
  }

  .status-right {
    font-family: var(--font-mono);
  }

  .toast {
    position: fixed;
    right: 26px;
    bottom: 46px;
    z-index: 30;
    display: flex;
    align-items: center;
    gap: 8px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 8px;
    padding: 10px 14px;
    color: #f5f5ee;
    background: rgba(18, 47, 43, 0.95);
    box-shadow: 0 12px 32px rgba(18, 47, 43, 0.22);
    font-size: 10.5px;
    animation: toast-in 180ms ease-out;
  }

  @keyframes pulse {
    0%,
    100% {
      opacity: 0.45;
    }
    50% {
      opacity: 1;
    }
  }

  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }

  @media (max-width: 1120px) {
    .navigator {
      width: 214px;
      min-width: 214px;
    }

    .stage-heading {
      align-items: flex-start;
      flex-direction: column;
      gap: 8px;
      padding-top: 14px;
      padding-bottom: 8px;
    }

    .stage-controls {
      align-self: flex-end;
      margin-top: -37px;
    }
  }

  @media (max-width: 860px) {
    .navigator {
      display: none;
    }

    .breadcrumb,
    .save-state {
      display: none;
    }

    .document-stage {
      padding: 0 10px;
    }

    .stage-controls {
      max-width: 100%;
      align-self: flex-start;
      margin-top: 0;
      overflow-x: auto;
    }

    .text-button,
    .control-rule {
      display: none;
    }

    .legend-row {
      gap: 9px;
    }

    .dblclick-tip {
      display: none !important;
    }
  }

  @media (max-width: 620px) {
    .compare-grid {
      grid-template-columns: repeat(2, minmax(316px, 1fr));
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scrollbar-width: thin;
    }

    .compare-grid :global(.editor-pane) {
      scroll-snap-align: start;
    }

    .status-center {
      display: none;
    }

    .status-left span:last-child {
      display: none;
    }

    .statusbar {
      font-size: 8px;
    }
  }
</style>
