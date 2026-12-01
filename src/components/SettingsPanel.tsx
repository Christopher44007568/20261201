import type { PageSettings, PageSize } from '../types';

interface SettingsPanelProps {
  settings: PageSettings;
  onChange: (next: PageSettings) => void;
}

interface SliderFieldProps {
  testId: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}

function SliderField({ testId, label, value, min, max, step = 1, unit = '', onChange }: SliderFieldProps) {
  return (
    <div className="field">
      <label>
        <span>{label}</span>
        <span>
          {value}
          {unit}
        </span>
      </label>
      <input
        type="range"
        data-testid={testId}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export function SettingsPanel({ settings, onChange }: SettingsPanelProps) {
  const patch = (partial: Partial<PageSettings>) => onChange({ ...settings, ...partial });

  return (
    <section className="panel">
      <h2>页面与排版</h2>
      <div className="panel-body">
        <div className="field-row">
          <div className="field">
            <label>
              <span>纸张</span>
            </label>
            <select
              value={settings.pageSize}
              onChange={(event) => patch({ pageSize: event.target.value as PageSize })}
            >
              <option value="A4">A4</option>
              <option value="Letter">Letter</option>
              <option value="Legal">Legal</option>
            </select>
          </div>
          <div className="field">
            <label>
              <span>方向</span>
            </label>
            <select
              value={settings.orientation}
              onChange={(event) =>
                patch({ orientation: event.target.value as PageSettings['orientation'] })
              }
            >
              <option value="portrait">纵向</option>
              <option value="landscape">横向</option>
            </select>
          </div>
        </div>

        <SliderField
          testId="font-size"
          label="正文字号"
          value={settings.fontSizePx}
          min={10}
          max={22}
          unit="px"
          onChange={(value) => patch({ fontSizePx: value })}
        />
        <SliderField
          testId="cell-padding"
          label="单元格内边距"
          value={settings.cellPaddingPx}
          min={2}
          max={14}
          unit="px"
          onChange={(value) => patch({ cellPaddingPx: value })}
        />
        <SliderField
          testId="line-height"
          label="行高倍数"
          value={settings.lineHeight}
          min={1.1}
          max={2}
          step={0.05}
          onChange={(value) => patch({ lineHeight: value })}
        />

        <div className="field-row">
          <SliderField
            testId="margin-top"
            label="上边距"
            value={settings.marginTopMm}
            min={6}
            max={40}
            unit="mm"
            onChange={(value) => patch({ marginTopMm: value })}
          />
          <SliderField
            testId="margin-bottom"
            label="下边距"
            value={settings.marginBottomMm}
            min={6}
            max={40}
            unit="mm"
            onChange={(value) => patch({ marginBottomMm: value })}
          />
        </div>
        <div className="field-row">
          <SliderField
            testId="margin-left"
            label="左边距"
            value={settings.marginLeftMm}
            min={6}
            max={40}
            unit="mm"
            onChange={(value) => patch({ marginLeftMm: value })}
          />
          <SliderField
            testId="margin-right"
            label="右边距"
            value={settings.marginRightMm}
            min={6}
            max={40}
            unit="mm"
            onChange={(value) => patch({ marginRightMm: value })}
          />
        </div>

        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={settings.repeatHeader}
            onChange={(event) => patch({ repeatHeader: event.target.checked })}
          />
          每页重复表头
        </label>
        <p className="hint">
          调整字号、内边距、行高或页边距后，会按真实 DOM 重新测量行高并重新分页。
        </p>
      </div>
    </section>
  );
}
