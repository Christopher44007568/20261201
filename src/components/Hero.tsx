import type { MergeSummary } from "../types";
import { Icon } from "./Icons";

interface HeroProps {
  summary: MergeSummary;
  endpointCount: number;
  loadedCount: number;
}

export function Hero({ summary, endpointCount, loadedCount }: HeroProps) {
  return (
    <section className="hero">
      <div className="hero__title">
        <span className="eyebrow">
          <Icon name="spark" size={13} />
          MULTI-ENVIRONMENT REVIEW
        </span>
        <h1>
          API 文档<span>对照台</span>
        </h1>
        <p>按端点对齐三份文档，把文本修改、参数冲突和示例差异分开审阅。</p>
      </div>

      <div className="hero__metrics">
        <div className="hero-metric hero-metric--loaded">
          <span className="hero-metric__label">文档载入</span>
          <strong>
            {loadedCount}
            <small>/3</small>
          </strong>
          <span className="hero-metric__note">{endpointCount} 个对齐端点</span>
        </div>
        <div className="hero-metric hero-metric--conflict">
          <span className="hero-metric__label">
            <Icon name="conflict" size={12} />
            独立冲突
          </span>
          <strong>{summary.totalConflicts}</strong>
          <span className="hero-metric__note">
            类型 {summary.typeConflicts} · 说明 {summary.descriptionConflicts}
          </span>
        </div>
        <div className="hero-metric hero-metric--text">
          <span className="hero-metric__label">
            <Icon name="text" size={12} />
            文本修改
          </span>
          <strong>{summary.textChanges}</strong>
          <span className="hero-metric__note">描述字段逐版本对照</span>
        </div>
        <div className="hero-metric hero-metric--code">
          <span className="hero-metric__label">
            <Icon name="code" size={12} />
            示例修改
          </span>
          <strong>{summary.exampleChanges}</strong>
          <span className="hero-metric__note">代码块原样保护</span>
        </div>
      </div>
    </section>
  );
}
