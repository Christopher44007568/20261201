import type { FieldChoice, InstitutionRecord, MergeChoices } from '../types'

type ComparableField = keyof MergeChoices

interface FieldComparisonProps {
  left: InstitutionRecord
  right: InstitutionRecord
  choices: MergeChoices
  onChange: (field: ComparableField, choice: FieldChoice) => void
}

const fields: Array<{
  key: ComparableField
  label: string
  hint: string
  allowUnion: boolean
}> = [
  { key: 'name', label: '机构名称', hint: '主名称', allowUnion: false },
  { key: 'aliases', label: '别名', hint: '检索入口', allowUnion: true },
  { key: 'address', label: '地址', hint: '地址择优', allowUnion: false },
  { key: 'externalId', label: '外部编号', hint: '登记标识', allowUnion: true },
]

function valueFor(record: InstitutionRecord, field: ComparableField): string[] {
  if (field === 'aliases') return record.aliases
  const value = record[field]
  return value ? [value] : []
}

function combinedValue(left: InstitutionRecord, right: InstitutionRecord, field: ComparableField): string[] {
  if (field === 'aliases') {
    return Array.from(new Set([...left.aliases, ...right.aliases, left.name, right.name]))
  }
  if (field === 'externalId') {
    return Array.from(new Set([left.externalId, right.externalId].filter(Boolean)))
  }
  return [...valueFor(left, field), ...valueFor(right, field)]
}

function FieldValue({ values, empty = '未填写' }: { values: string[]; empty?: string }) {
  if (values.length === 0) return <span className="field-empty">{empty}</span>
  if (values.length === 1) return <span>{values[0]}</span>
  return (
    <span className="field-value-list">
      {values.map((value) => (
        <span key={value}>{value}</span>
      ))}
    </span>
  )
}

export function FieldComparison({
  left,
  right,
  choices,
  onChange,
}: FieldComparisonProps) {
  return (
    <div className="field-comparison-wrap">
      <table className="field-comparison">
        <thead>
          <tr>
            <th>字段</th>
            <th><span className="record-letter">A</span> 采用此记录</th>
            <th><span className="record-letter b">B</span> 采用此记录</th>
            <th>字段择优</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => {
            const leftValue = valueFor(left, field.key)
            const rightValue = valueFor(right, field.key)
            const isDifferent = JSON.stringify(leftValue) !== JSON.stringify(rightValue)
            const choice = choices[field.key]
            return (
              <tr key={field.key} className={isDifferent ? 'has-difference' : ''}>
                <th scope="row">
                  <strong>{field.label}</strong>
                  <span>{field.hint}</span>
                </th>
                <td>
                  <button
                    type="button"
                    className={`comparison-value${choice === 'left' || choice === 'union' ? ' chosen' : ''}`}
                    onClick={() => onChange(field.key, 'left')}
                  >
                    <FieldValue values={leftValue} />
                  </button>
                </td>
                <td>
                  <button
                    type="button"
                    className={`comparison-value${choice === 'right' || choice === 'union' ? ' chosen' : ''}`}
                    onClick={() => onChange(field.key, 'right')}
                  >
                    <FieldValue values={rightValue} />
                  </button>
                </td>
                <td>
                  <div className="choice-group" aria-label={`${field.label}采用方式`}>
                    <button
                      type="button"
                      className={choice === 'left' ? 'active' : ''}
                      aria-pressed={choice === 'left'}
                      onClick={() => onChange(field.key, 'left')}
                    >
                      A
                    </button>
                    <button
                      type="button"
                      className={choice === 'right' ? 'active' : ''}
                      aria-pressed={choice === 'right'}
                      onClick={() => onChange(field.key, 'right')}
                    >
                      B
                    </button>
                    {field.allowUnion && (
                      <button
                        type="button"
                        className={choice === 'union' ? 'active' : ''}
                        aria-pressed={choice === 'union'}
                        onClick={() => onChange(field.key, 'union')}
                      >
                        合并
                      </button>
                    )}
                  </div>
                  {field.key === 'externalId' &&
                    left.externalId &&
                    right.externalId &&
                    left.externalId !== right.externalId && (
                      <span className="field-warning">编号不一致</span>
                    )}
                  {field.key === 'externalId' && choice === 'union' && (
                    <span className="field-output">
                      预览：<FieldValue values={combinedValue(left, right, field.key)} />
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
