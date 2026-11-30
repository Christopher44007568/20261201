import { css } from 'lit';

export const sharedStyles = css`
  :host {
    font-family: 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
    color: #1f2933;
    box-sizing: border-box;
  }
  *,
  *::before,
  *::after {
    box-sizing: inherit;
  }
  button {
    font: inherit;
    cursor: pointer;
    border: 1px solid #cbd2d9;
    background: #fff;
    border-radius: 6px;
    padding: 4px 10px;
  }
  button:hover {
    background: #f0f4f8;
  }
  button.primary {
    background: #0b6bcb;
    border-color: #0b6bcb;
    color: #fff;
  }
  button.primary:hover {
    background: #0959a8;
  }
  button.danger {
    color: #c0392b;
    border-color: #e5b8b2;
  }
  input,
  textarea,
  select {
    font: inherit;
    border: 1px solid #cbd2d9;
    border-radius: 6px;
    padding: 4px 8px;
    background: #fff;
    color: inherit;
  }
  input:focus,
  textarea:focus,
  select:focus {
    outline: 2px solid #7fb3e8;
    outline-offset: 0;
  }
  .muted {
    color: #7b8794;
    font-size: 12px;
  }
`;
