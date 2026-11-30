<script lang="ts">
  import Icon from "../lib/Icon.svelte";
  import { getDocumentStats } from "../lib/sample-document";
  import type { PolicyDocument } from "../lib/types";

  interface Props {
    document: PolicyDocument;
    savedAt: string;
    onopen: () => void;
  }

  let { document, savedAt, onopen }: Props = $props();
  const stats = $derived(getDocumentStats(document));

  function formatDate(value: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "刚刚";
    return date.toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
</script>

<div class="library">
  <header class="library-topbar">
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
    <div class="top-status">
      <span class="pulse-dot"></span>
      浏览器本地工作区
    </div>
    <div class="privacy-label">
      <Icon name="shield" size={14} />
      无云端连接
    </div>
  </header>

  <main class="library-main">
    <section class="library-hero">
      <div>
        <span class="hero-kicker">LOCAL DOCUMENT WORKSPACE · 01</span>
        <h1>文档仍在原处。</h1>
        <p>对照状态、编辑内容与折叠位置已经保存在此浏览器中，可随时继续。</p>
      </div>
      <div class="hero-date">
        <span>LAST LOCAL SAVE</span>
        <strong>{formatDate(savedAt)}</strong>
      </div>
    </section>

    <section class="document-card">
      <div class="card-accent" aria-hidden="true">
        <div class="accent-rule"></div>
        <span class="accent-letter">衡</span>
        <div class="accent-index">POLICY / 2026</div>
      </div>

      <div class="card-main">
        <div class="card-kicker">
          <span class="closed-status"><i></i> 已关闭 · 本地草稿</span>
          <span>{document.documentNo}</span>
        </div>
        <h2>{document.title}</h2>
        <div class="card-subtitle">
          <span>{document.subtitle}</span>
          <span>{document.leftLabel} → {document.rightLabel}</span>
        </div>

        <div class="stat-grid">
          <div>
            <span>段落总数</span>
            <strong>{stats.paragraphs.toLocaleString()}</strong>
          </div>
          <div>
            <span>差异段落</span>
            <strong class="gold">{stats.changed.toLocaleString()}</strong>
          </div>
          <div>
            <span>双版字符</span>
            <strong>{Math.round(stats.totalChars / 10_000)}<small> 万</small></strong>
          </div>
          <div>
            <span>章节</span>
            <strong>{document.sections.length}</strong>
          </div>
        </div>

        <div class="diff-progress">
          <div class="progress-copy">
            <span>版本差异密度</span>
            <span>{((stats.changed / stats.paragraphs) * 100).toFixed(1)}%</span>
          </div>
          <div class="progress-track">
            <span style={`width:${Math.max(2, (stats.changed / stats.paragraphs) * 100)}%`}></span>
          </div>
        </div>

        <div class="card-actions">
          <button type="button" class="open-button" onclick={onopen}>
            打开对照编辑器
            <Icon name="arrow-right" size={16} />
          </button>
          <span class="open-note">
            <Icon name="clock" size={13} />
            恢复全部差异与折叠状态
          </span>
        </div>
      </div>

      <aside class="card-aside">
        <span class="aside-label">SESSION SNAPSHOT</span>
        <div class="aside-block">
          <Icon name="database" size={17} />
          <div>
            <strong>完整文本快照</strong>
            <span>左右两版全文均保存在本地</span>
          </div>
        </div>
        <div class="aside-block">
          <Icon name="layers" size={17} />
          <div>
            <strong>差异状态一致</strong>
            <span>依据文本内容重新推导</span>
          </div>
        </div>
        <div class="aside-block">
          <Icon name="check" size={17} />
          <div>
            <strong>自动保存完成</strong>
            <span>{stats.changed} 处差异已保留</span>
          </div>
        </div>
        <div class="aside-foot">
          <span>此设备</span>
          <span class="device-dot"></span>
          <span>LocalStorage</span>
        </div>
      </aside>
    </section>

    <section class="assurance-row">
      <div>
        <span class="assurance-number">01</span>
        <strong>仅使用浏览器数据</strong>
        <p>不连接后端、云存储、模型 API 或平台账号。</p>
      </div>
      <div>
        <span class="assurance-number">02</span>
        <strong>编辑不因虚拟化丢失</strong>
        <p>不可见段落仍保留在完整文本模型中。</p>
      </div>
      <div>
        <span class="assurance-number">03</span>
        <strong>关闭后可完整恢复</strong>
        <p>文本与界面状态从本地快照一致还原。</p>
      </div>
    </section>
  </main>
</div>

<style>
  .library {
    display: flex;
    min-height: 100vh;
    flex-direction: column;
    overflow-y: auto;
    color: var(--ink);
    background:
      radial-gradient(circle at 82% 2%, rgba(185, 156, 99, 0.1), transparent 27%),
      #eef0e9;
  }

  .library-topbar {
    display: flex;
    min-height: 62px;
    align-items: center;
    gap: 20px;
    padding: 0 clamp(22px, 5vw, 72px);
    color: #eff3ec;
    background: #102e2a;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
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
    letter-spacing: 0.13em;
  }

  .brand-copy span {
    color: rgba(239, 243, 236, 0.54);
    font-size: 10px;
    letter-spacing: 0.1em;
  }

  .top-status {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-left: auto;
    color: rgba(239, 243, 236, 0.58);
    font-size: 9.5px;
  }

  .pulse-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #6eb49e;
    box-shadow: 0 0 0 3px rgba(110, 180, 158, 0.13);
  }

  .privacy-label {
    display: flex;
    align-items: center;
    gap: 6px;
    border: 1px solid rgba(255, 255, 255, 0.13);
    border-radius: 20px;
    padding: 4px 9px;
    color: rgba(239, 243, 236, 0.67);
    font-size: 9px;
  }

  .library-main {
    width: min(1120px, calc(100% - 48px));
    margin: 0 auto;
    padding: clamp(42px, 7vh, 78px) 0 38px;
  }

  .library-hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 30px;
    margin-bottom: 30px;
  }

  .hero-kicker {
    color: #8f988d;
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.15em;
  }

  .library-hero h1 {
    margin: 9px 0 7px;
    font-family: var(--font-document);
    font-size: clamp(34px, 5vw, 52px);
    font-weight: 500;
    letter-spacing: 0.01em;
  }

  .library-hero p {
    margin: 0;
    color: #7d877c;
    font-size: 12px;
    line-height: 1.8;
  }

  .hero-date {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 5px;
    padding-bottom: 4px;
  }

  .hero-date span {
    color: #9ba399;
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.13em;
  }

  .hero-date strong {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 500;
  }

  .document-card {
    display: grid;
    grid-template-columns: 174px minmax(0, 1fr) 246px;
    overflow: hidden;
    border: 1px solid #d8ddd4;
    border-radius: 16px;
    background: #fbfbf7;
    box-shadow: 0 24px 70px rgba(31, 54, 48, 0.08);
  }

  .card-accent {
    position: relative;
    min-height: 410px;
    overflow: hidden;
    color: #d9c396;
    background:
      linear-gradient(rgba(255, 255, 255, 0.025) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255, 255, 255, 0.025) 1px, transparent 1px),
      #14352f;
    background-size: 28px 28px;
  }

  .accent-rule {
    position: absolute;
    top: 35px;
    bottom: 35px;
    left: 31px;
    width: 1px;
    background: rgba(217, 195, 150, 0.3);
  }

  .accent-letter {
    position: absolute;
    top: 76px;
    left: 42px;
    font-family: var(--font-document);
    font-size: 84px;
    font-weight: 600;
    line-height: 1;
    opacity: 0.81;
    writing-mode: vertical-rl;
  }

  .accent-index {
    position: absolute;
    right: 22px;
    bottom: 28px;
    color: rgba(217, 195, 150, 0.45);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.12em;
    writing-mode: vertical-rl;
  }

  .card-main {
    padding: 33px 36px 30px;
  }

  .card-kicker {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    color: #9ca399;
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .closed-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: #788277;
  }

  .closed-status i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #b1b8ae;
  }

  .card-main h2 {
    margin: 15px 0 6px;
    font-family: var(--font-document);
    font-size: clamp(25px, 3vw, 34px);
    font-weight: 600;
    letter-spacing: 0.03em;
  }

  .card-subtitle {
    display: flex;
    align-items: center;
    gap: 9px;
    color: #8e978c;
    font-size: 10px;
  }

  .card-subtitle span:first-child {
    border-radius: 3px;
    padding: 2px 7px;
    color: #7d6a48;
    background: #eee8da;
    font-size: 8.5px;
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    margin-top: 28px;
    border-top: 1px solid #e4e7df;
    border-bottom: 1px solid #e4e7df;
  }

  .stat-grid > div {
    display: flex;
    min-height: 61px;
    flex-direction: column;
    justify-content: center;
    gap: 3px;
    border-right: 1px solid #e4e7df;
    padding: 0 14px;
  }

  .stat-grid > div:first-child {
    padding-left: 0;
  }

  .stat-grid > div:last-child {
    border-right: 0;
  }

  .stat-grid span {
    color: #989f95;
    font-size: 8px;
  }

  .stat-grid strong {
    font-family: var(--font-mono);
    font-size: 18px;
    font-weight: 500;
  }

  .stat-grid strong.gold {
    color: #9d722c;
  }

  .stat-grid small {
    font-size: 8px;
    font-weight: 400;
  }

  .diff-progress {
    margin-top: 18px;
  }

  .progress-copy {
    display: flex;
    justify-content: space-between;
    color: #929a90;
    font-size: 8px;
  }

  .progress-track {
    height: 3px;
    margin-top: 7px;
    overflow: hidden;
    border-radius: 4px;
    background: #e7eae3;
  }

  .progress-track span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, #b88a3f, #d4b677);
  }

  .card-actions {
    display: flex;
    align-items: center;
    gap: 15px;
    margin-top: 24px;
  }

  .open-button {
    display: inline-flex;
    height: 39px;
    align-items: center;
    gap: 20px;
    border: 0;
    border-radius: 6px;
    padding: 0 16px;
    color: #f5f5ee;
    background: #164e44;
    font-family: var(--font-ui);
    font-size: 10.5px;
    cursor: pointer;
    box-shadow: 0 8px 20px rgba(22, 78, 68, 0.16);
    transition: background 130ms ease, transform 130ms ease;
  }

  .open-button:hover {
    background: #1d6254;
    transform: translateY(-1px);
  }

  .open-note {
    display: flex;
    align-items: center;
    gap: 5px;
    color: #939b91;
    font-size: 8.5px;
  }

  .card-aside {
    border-left: 1px solid #e2e5dd;
    padding: 33px 24px;
    background: #f7f7f2;
  }

  .aside-label {
    color: #9da49a;
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.13em;
  }

  .aside-block {
    display: flex;
    gap: 10px;
    margin-top: 21px;
    color: #47776c;
  }

  .aside-block div {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .aside-block strong {
    color: #566257;
    font-size: 9.5px;
    font-weight: 500;
  }

  .aside-block span {
    color: #999f96;
    font-size: 8px;
    line-height: 1.5;
  }

  .aside-foot {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 45px;
    border-top: 1px solid #e2e5dd;
    padding-top: 14px;
    color: #a2a99f;
    font-family: var(--font-mono);
    font-size: 7.5px;
  }

  .device-dot {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: #b6bdb3;
  }

  .assurance-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1px;
    margin-top: 17px;
    overflow: hidden;
    border: 1px solid #dde1d8;
    border-radius: 9px;
    background: #dde1d8;
  }

  .assurance-row > div {
    position: relative;
    padding: 18px 20px 18px 48px;
    background: rgba(249, 249, 245, 0.76);
  }

  .assurance-number {
    position: absolute;
    top: 20px;
    left: 19px;
    color: #b1b8ae;
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .assurance-row strong {
    display: block;
    color: #59655a;
    font-size: 9.5px;
    font-weight: 500;
  }

  .assurance-row p {
    margin: 4px 0 0;
    color: #979f95;
    font-size: 8px;
    line-height: 1.6;
  }

  @media (max-width: 900px) {
    .document-card {
      grid-template-columns: 120px minmax(0, 1fr);
    }

    .card-aside {
      display: none;
    }

    .accent-letter {
      left: 30px;
      font-size: 66px;
    }

    .stat-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    .stat-grid > div:nth-child(2) {
      border-right: 0;
    }

    .stat-grid > div:nth-child(-n + 2) {
      border-bottom: 1px solid #e4e7df;
    }

    .stat-grid > div:nth-child(3) {
      padding-left: 0;
    }
  }

  @media (max-width: 640px) {
    .library-main {
      width: calc(100% - 28px);
      padding-top: 34px;
    }

    .library-hero {
      align-items: flex-start;
      flex-direction: column;
    }

    .hero-date {
      align-items: flex-start;
    }

    .document-card {
      grid-template-columns: 1fr;
    }

    .card-accent {
      display: none;
    }

    .card-main {
      padding: 24px 20px;
    }

    .assurance-row {
      grid-template-columns: 1fr;
    }

    .top-status {
      display: none;
    }
  }
</style>
