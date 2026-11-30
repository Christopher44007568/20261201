import type { LevelFormatConfig } from '../lib/types';

interface Props {
  formats: LevelFormatConfig;
  onChange: (f: LevelFormatConfig) => void;
}

const OPTIONS: {
  key: keyof LevelFormatConfig;
  label: string;
  choices: { value: string; label: string }[];
}[] = [
  {
    key: 'chapter', label: '章',
    choices: [
      { value: 'chinese', label: '第一章（中文数字）' },
      { value: 'arabic', label: '第1章（阿拉伯数字）' },
    ],
  },
  {
    key: 'section', label: '节',
    choices: [
      { value: 'chinese', label: '第一节（中文数字）' },
      { value: 'arabic', label: '第1节（阿拉伯数字）' },
    ],
  },
  {
    key: 'article', label: '条',
    choices: [
      { value: 'chinese', label: '第一条（中文数字）' },
      { value: 'arabic', label: '第1条（阿拉伯数字）' },
    ],
  },
  {
    key: 'paragraph', label: '款',
    choices: [
      { value: 'paren-chinese', label: '（一）' },
      { value: 'paren-arabic', label: '（1）' },
      { value: 'dunhao-chinese', label: '一、' },
      { value: 'dunhao-arabic', label: '1、' },
    ],
  },
  {
    key: 'item', label: '项',
    choices: [
      { value: 'dot-arabic', label: '1.' },
      { value: 'dunhao-arabic', label: '1、' },
      { value: 'paren-arabic', label: '（1）' },
      { value: 'paren-chinese', label: '（一）' },
    ],
  },
];

export default function FormatPanel({ formats, onChange }: Props) {
  return (
    <div className="format-grid">
      {OPTIONS.map((o) => (
        <FormatRow
          key={o.key}
          label={o.label}
          value={formats[o.key]}
          choices={o.choices}
          onChange={(v) =>
            onChange({ ...formats, [o.key]: v } as LevelFormatConfig)
          }
        />
      ))}
    </div>
  );
}

function FormatRow({
  label, value, choices, onChange,
}: {
  label: string;
  value: string;
  choices: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <>
      <label>{label}编号格式</label>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {choices.map((c) => (
          <option key={c.value} value={c.value}>{c.label}</option>
        ))}
      </select>
    </>
  );
}
