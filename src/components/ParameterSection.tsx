import {
  ENVIRONMENTS,
  type EnvironmentDefinition,
  type MergedEndpoint,
  type MergedParameter,
} from "../types";
import { Icon } from "./Icons";

interface ParameterSectionProps {
  endpoint: MergedEndpoint;
}

function EnvironmentHeader({
  environment,
}: {
  environment: EnvironmentDefinition;
}) {
  return (
    <span className="parameter-env-heading">
      <i style={{ backgroundColor: environment.accent }} />
      {environment.shortLabel}
    </span>
  );
}

function ParameterRow({
  parameter,
  environments,
}: {
  parameter: MergedParameter;
  environments: EnvironmentDefinition[];
}) {
  return (
    <tr className={parameter.conflicts.length ? "is-conflicted" : ""}>
      <th scope="row">
        <div className="parameter-name">
          <code>{parameter.name}</code>
          {parameter.conflicts.length ? (
            <span
              className="parameter-conflict-count"
              title={`${parameter.conflicts.length} 个独立冲突`}
            >
              <Icon name="conflict" size={11} />
              {parameter.conflicts.length}
            </span>
          ) : null}
        </div>
        <div className="parameter-tags">
          {parameter.values.dev?.location ? (
            <span>{parameter.values.dev.location}</span>
          ) : null}
          <span>
            {parameter.requiredChanged ? "必填规则有差异" : "必填规则一致"}
          </span>
        </div>
      </th>
      {environments.map((environment) => {
        const value = parameter.values[environment.id];
        return (
          <td key={environment.id}>
            {value ? (
              <>
                <div className="parameter-type-row">
                  <code
                    className={
                      parameter.typeChanged ? "type-value is-changed" : "type-value"
                    }
                  >
                    {value.type || "未声明"}
                  </code>
                  {value.required ? (
                    <span
                      className={`required-chip ${
                        value.required === "是" ? "is-required" : ""
                      }`}
                    >
                      {value.required === "是" ? "必填" : value.required}
                    </span>
                  ) : null}
                </div>
                <p
                  className={
                    parameter.descriptionChanged
                      ? "parameter-description is-changed"
                      : "parameter-description"
                  }
                >
                  {value.description || "未提供说明"}
                </p>
              </>
            ) : (
              <span className="missing-value">未声明</span>
            )}
          </td>
        );
      })}
    </tr>
  );
}

export function ParameterSection({ endpoint }: ParameterSectionProps) {
  const conflictCount = endpoint.conflicts.length;

  return (
    <section className="content-section" id="parameters">
      <header className="section-heading">
        <div className="section-heading__title">
          <span className="section-icon section-icon--table">
            <Icon name="code" size={16} />
          </span>
          <div>
            <h2>参数对照</h2>
            <p>同名字段按版本对齐，类型与说明分别检查</p>
          </div>
        </div>
        {conflictCount ? (
          <span className="section-state section-state--conflict">
            <Icon name="conflict" size={13} />
            {conflictCount} 个冲突
          </span>
        ) : (
          <span className="section-state">无参数冲突</span>
        )}
      </header>

      {endpoint.parameters.length ? (
        <div className="parameter-table-wrap">
          <table className="parameter-table">
            <thead>
              <tr>
                <th scope="col">参数</th>
                {ENVIRONMENTS.map((environment) => (
                  <th key={environment.id} scope="col">
                    <EnvironmentHeader environment={environment} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {endpoint.parameters.map((parameter) => (
                <ParameterRow
                  environments={ENVIRONMENTS}
                  key={parameter.name}
                  parameter={parameter}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-section">
          <Icon name="text" size={20} />
          <p>该端点未声明请求参数</p>
        </div>
      )}

      <div className="table-footnote">
        <Icon name="shield" size={13} />
        <span>
          “参数类型冲突”与“参数说明冲突”独立记录，不会合并为同一条。
        </span>
      </div>
    </section>
  );
}
