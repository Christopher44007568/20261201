import {
  ENVIRONMENTS,
  ENVIRONMENT_IDS,
  type MergedEndpoint,
} from "../types";
import { DiffText } from "./DiffText";
import { Icon } from "./Icons";

interface DescriptionSectionProps {
  endpoint: MergedEndpoint;
}

export function DescriptionSection({
  endpoint,
}: DescriptionSectionProps) {
  return (
    <section className="content-section" id="description">
      <header className="section-heading">
        <div className="section-heading__title">
          <span className="section-icon section-icon--text">
            <Icon name="text" size={16} />
          </span>
          <div>
            <h2>接口描述</h2>
            <p>按开发 → 预发布 → 正式的顺序对照文本修改</p>
          </div>
        </div>
        <span
          className={`section-state ${
            endpoint.descriptionChanged ? "section-state--changed" : ""
          }`}
        >
          {endpoint.descriptionChanged ? "文本已修改" : "文本一致"}
        </span>
      </header>

      <div className="description-grid">
        {ENVIRONMENTS.map((environment, index) => {
          const value = endpoint.descriptions[environment.id];
          const previousId = ENVIRONMENT_IDS[index - 1];
          const previous = previousId
            ? endpoint.descriptions[previousId]
            : undefined;
          const changed =
            value !== undefined &&
            previous !== undefined &&
            value.trim() !== previous.trim();

          return (
            <article
              className={`description-card ${changed ? "is-changed" : ""}`}
              key={environment.id}
            >
              <div className="description-card__head">
                <span
                  className="environment-dot"
                  style={{ backgroundColor: environment.accent }}
                />
                <strong>{environment.shortLabel}</strong>
                <span className="description-card__comparison">
                  {index === 0
                    ? "基线"
                    : changed
                      ? `较${ENVIRONMENTS[index - 1].shortLabel}有修改`
                      : "与上一版一致"}
                </span>
              </div>
              {value ? (
                <p>
                  <DiffText
                    after={value}
                    before={index > 0 && previous ? previous : undefined}
                  />
                </p>
              ) : (
                <p className="missing-value">此版本未收录该端点</p>
              )}
            </article>
          );
        })}
      </div>

      <div className="diff-legend">
        <span>
          <i className="legend-swatch legend-swatch--removed" />
          相比上一版本移除
        </span>
        <span>
          <i className="legend-swatch legend-swatch--added" />
          相比上一版本新增
        </span>
        <span className="diff-legend__hint">
          仅在文本层高亮，不解析示例代码
        </span>
      </div>
    </section>
  );
}
