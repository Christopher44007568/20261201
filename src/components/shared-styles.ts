import { css } from 'lit';

export const panelStyles = css`
  .panel {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 16px 20px;
    margin-bottom: 16px;
  }
  h2 {
    font-size: 16px;
    margin: 0 0 12px;
    color: #0f172a;
  }
  h3 {
    font-size: 14px;
    margin: 16px 0 8px;
    color: #334155;
  }
  button {
    font: inherit;
    border: 1px solid #cbd5e1;
    background: #fff;
    border-radius: 6px;
    padding: 6px 14px;
    cursor: pointer;
    color: #1f2933;
  }
  button:hover {
    background: #f1f5f9;
  }
  button.primary {
    background: #2563eb;
    border-color: #2563eb;
    color: #fff;
  }
  button.primary:hover {
    background: #1d4ed8;
  }
  button.danger {
    background: #dc2626;
    border-color: #dc2626;
    color: #fff;
  }
  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  input[type='text'],
  select,
  textarea {
    font: inherit;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 6px 10px;
    background: #fff;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    font-size: 13px;
  }
  th,
  td {
    border: 1px solid #e2e8f0;
    padding: 5px 8px;
    text-align: left;
    white-space: nowrap;
  }
  th {
    background: #f8fafc;
  }
  .muted {
    color: #64748b;
    font-size: 12px;
  }
  .badge {
    display: inline-block;
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 12px;
    background: #e0e7ff;
    color: #3730a3;
  }
  .warn {
    color: #b45309;
  }
  .ok {
    color: #15803d;
  }
  .err {
    color: #b91c1c;
  }
  .scroll {
    overflow: auto;
    max-width: 100%;
  }
`;
