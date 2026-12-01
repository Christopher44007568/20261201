<script lang="ts">
  import { getWorkspace } from './workspace.svelte';
  import {
    MARKER_KEY,
    runFiftyIssueCycle,
    verifyRestoredState,
    type AcceptanceProgress,
    type AcceptanceResult,
    type PersistenceMarker
  } from '../core/acceptance';
  import { deleteMarker, loadMarker, saveMarker } from '../core/persistence';

  const workspace = getWorkspace();
  let running = $state(false);
  let progress = $state<AcceptanceProgress | null>(null);
  let result = $state<AcceptanceResult | null>(null);
  let phaseTwo = $state<AcceptanceResult | null>(null);
  let reloadNotice = $state('');

  async function runPhaseOne() {
    running = true;
    result = null;
    phaseTwo = null;
    reloadNotice = '';
    await deleteMarker(MARKER_KEY);
    try {
      const { marker, result: cycleResult } = await runFiftyIssueCycle(workspace.store, (value) => {
        progress = value;
      }, () => {
        const viewport = document.querySelector<HTMLElement>('.viewport');
        return viewport ? Math.round(viewport.scrollTop) : 0;
      });
      await workspace.flush();
      await saveMarker<PersistenceMarker>(MARKER_KEY, marker);
      result = cycleResult;
      if (cycleResult.ok) {
        reloadNotice = '阶段一完成，1.2 秒后自动刷新页面以验证持久化恢复。';
        setTimeout(() => window.location.reload(), 1200);
      }
    } catch (error) {
      result = {
        ok: false,
        rounds: progress?.round ?? 0,
        failures: [`执行异常：${error instanceof Error ? error.message : String(error)}`],
        startedAt: Date.now(),
        finishedAt: Date.now(),
        durationMs: 0
      };
    } finally {
      running = false;
    }
  }

  async function checkReloadedPhase(attempt = 0): Promise<void> {
    const marker = await loadMarker<PersistenceMarker>(MARKER_KEY);
    if (!marker) {
      if (attempt < 20) {
        setTimeout(() => void checkReloadedPhase(attempt + 1), 250);
      }
      return;
    }
    const verifyResult = verifyRestoredState(workspace.store.getState(), marker);
    reloadNotice = verifyResult.ok
      ? '阶段二通过：刷新后的段落选择、滚动位置、未保存草稿与已处理计数全部准确恢复。'
      : '阶段二存在失败项，请查看下方明细。';
    phaseTwo = verifyResult;
  }

  $effect(() => {
    if (workspace.ready) {
      void checkReloadedPhase();
      return;
    }
  });

  async function resetWorkspace() {
    if (!window.confirm('将重新生成本地样本文档，当前 IndexedDB 数据会被覆盖，是否继续？')) return;
    await deleteMarker(MARKER_KEY);
    await workspace.regenerateSample();
    result = null;
    phaseTwo = null;
    progress = null;
    reloadNotice = '已重置为新的本地样本。';
  }
</script>

<section class="panel acceptance">
  <h2>验收自测</h2>
  <p class="muted">
    自动连续处理 50 个混合问题（编辑 / 评论 / 修订建议），保留未保存草稿，随后刷新页面核对恢复结果。全程仅访问浏览器本地数据。
  </p>
  <div class="actions">
    <button class="primary" disabled={running} onclick={runPhaseOne}>
      {running ? '处理中…' : '运行 50 题验收'}
    </button>
    <button disabled={running} onclick={resetWorkspace}>重置本地样本</button>
  </div>
  {#if progress}
    <div class="progress">
      <div class="bar" style={`width:${(progress.round / progress.total) * 100}%`}></div>
      <span>第 {progress.round} / {progress.total} 题（{progress.issueId}）</span>
    </div>
  {/if}
  {#if reloadNotice}
    <p class="notice">{reloadNotice}</p>
  {/if}
  {#if result}
    <div class="result" class:ok={result.ok} class:bad={!result.ok}>
      <strong>阶段一：{result.ok ? '✓ 通过' : '× 失败'}</strong>
      <span>轮次 {result.rounds} · 耗时 {result.durationMs}ms</span>
      {#each result.failures as failure (failure)}
        <p class="failure">{failure}</p>
      {/each}
    </div>
  {/if}
  {#if phaseTwo}
    <div class="result" class:ok={phaseTwo.ok} class:bad={!phaseTwo.ok}>
      <strong>阶段二（刷新恢复）：{phaseTwo.ok ? '✓ 通过' : '× 失败'}</strong>
      <span>耗时 {phaseTwo.durationMs}ms</span>
      {#each phaseTwo.failures as failure (failure)}
        <p class="failure">{failure}</p>
      {/each}
    </div>
  {/if}
</section>

<style>
  .acceptance {
    border-top: 1px solid var(--line);
    padding: 10px 12px;
  }

  h2 {
    font-size: 14px;
    margin: 0 0 6px;
  }

  .muted {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.6;
    margin: 0 0 8px;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .progress {
    position: relative;
    margin-top: 10px;
    height: 22px;
    background: var(--line);
    border-radius: 999px;
    overflow: hidden;
    font-size: 11px;
  }

  .bar {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--accent);
    opacity: 0.85;
  }

  .progress span {
    position: relative;
    line-height: 22px;
    padding: 0 10px;
    color: #fff;
    mix-blend-mode: difference;
  }

  .notice {
    color: var(--accent);
    font-size: 12px;
    margin: 8px 0 0;
  }

  .result {
    margin-top: 10px;
    padding: 8px 10px;
    border-radius: 8px;
    font-size: 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .result.ok {
    background: #dcfce7;
    color: var(--ok);
  }

  .result.bad {
    background: #fee2e2;
    color: var(--danger);
  }

  .failure {
    margin: 0;
  }
</style>
