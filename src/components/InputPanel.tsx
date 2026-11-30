interface Props {
  label: string;
  value: string;
  onChange: (v: string) => void;
}

export function DocInput({ label, value, onChange }: Props) {
  const loadFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result ?? ''));
    reader.readAsText(file);
  };
  return (
    <div className="doc-input">
      <div className="doc-input-head">
        <strong>{label}</strong>
        <label className="file-btn">
          导入文本文件
          <input
            type="file"
            accept=".txt,.md,text/plain"
            hidden
            onChange={(e) => loadFile(e.target.files?.[0])}
          />
        </label>
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`粘贴${label}全文…`}
        rows={10}
      />
    </div>
  );
}
