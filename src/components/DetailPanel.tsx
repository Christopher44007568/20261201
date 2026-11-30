import type { MergedEndpoint } from "../types";
import { DescriptionSection } from "./DescriptionSection";
import { ExampleSection } from "./ExampleSection";
import { Icon } from "./Icons";
import { ParameterSection } from "./ParameterSection";

interface DetailPanelProps {
  endpoint?: MergedEndpoint;
  onCopyPath: (path: string) => void;
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}

export function DetailPanel({ endpoint, onCopyPath }: DetailPanelProps) {
  if (!endpoint) {
    return (
      <section className="detail-panel detail-panel--empty">
        <div>
          <span>
            <Icon name="file" size={25} />
          </span>
          <h2>没有可对照的端点</h2>
          <p>请从左侧选择端点，或导入包含 “## GET /path” 标题的文档。</p>
        </div>
      </section>
    );
  }

  const exampleChanges = endpoint.examples.filter(
    (example) => example.changed,
  ).length;

  return (
    <section className="detail-panel">
      <header className="detail-header">
        <div className="detail-header__eyebrow">
          <span>ENDPOINT DETAIL</span>
          <i />
          <span>{endpoint.availableIn.length}/3 个版本文档已对齐</span>
        </div>

        <div className="detail-title-row">
          <span
            className={`method-badge method-badge--${endpoint.method.toLowerCase()} method-badge--large`}
          >
            {endpoint.method}
          </span>
          <h1>{endpoint.path}</h1>
          <button
            aria-label="复制端点路径"
            className="icon-button copy-path"
            onClick={() => onCopyPath(endpoint.path)}
            title="复制路径"
            type="button"
          >
            <Icon name="copy" size={15} />
          </button>
        </div>

        <div className="detail-subline">
          <p>{endpoint.title}</p>
          <span className="detail-subline__dot" />
          <span>{endpoint.parameters.length} 个参数</span>
          <span className="detail-subline__dot" />
          <span>{endpoint.examples.length} 个示例块</span>
        </div>

        <div className="detail-status-row">
          <span
            className={`review-status ${
              endpoint.conflicts.length ? "has-conflict" : "is-clean"
            }`}
          >
            {endpoint.conflicts.length ? (
              <>
                <Icon name="conflict" size={13} />
                {endpoint.conflicts.length} 个字段冲突
              </>
            ) : (
              <>
                <Icon name="check" size={13} />
                参数无冲突
              </>
            )}
          </span>
          {endpoint.descriptionChanged ? (
            <span className="review-status review-status--text">
              <Icon name="text" size={13} />
              描述文本有修改
            </span>
          ) : null}
          {exampleChanges ? (
            <span className="review-status review-status--code">
              <Icon name="code" size={13} />
              {exampleChanges} 组示例有修改
            </span>
          ) : null}
        </div>
      </header>

      <nav aria-label="端点章节" className="section-jump">
        <button onClick={() => scrollToSection("description")} type="button">
          描述
        </button>
        <button onClick={() => scrollToSection("parameters")} type="button">
          参数
          {endpoint.conflicts.length ? (
            <span>{endpoint.conflicts.length}</span>
          ) : null}
        </button>
        <button onClick={() => scrollToSection("examples")} type="button">
          示例
          {exampleChanges ? <span>{exampleChanges}</span> : null}
        </button>
        <span className="section-jump__spacer" />
        <span className="section-jump__hint">
          <Icon name="lock" size={11} />
          示例代码不参与结构解析
        </span>
      </nav>

      <div className="detail-content">
        <DescriptionSection endpoint={endpoint} />
        <ParameterSection endpoint={endpoint} />
        <ExampleSection endpoint={endpoint} />
      </div>
    </section>
  );
}
