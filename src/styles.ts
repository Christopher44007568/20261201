import { css } from "lit";

export const appStyles = css`
  :host {
    --ink: #20211e;
    --ink-soft: #41423c;
    --muted: #77776e;
    --faint: #a7a59a;
    --line: #d9d5cb;
    --line-soft: #e8e4da;
    --paper: #fbfaf6;
    --paper-strong: #fffefb;
    --canvas: #efede6;
    --accent: #c45135;
    --accent-strong: #a63d25;
    --accent-soft: #f7e5de;
    --green: #2f7259;
    --green-soft: #e5f0e9;
    --mono: "SFMono-Regular", "Cascadia Code", "Roboto Mono", Consolas,
      monospace;
    display: block;
    min-height: 100vh;
    color: var(--ink);
  }

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }

  button {
    cursor: pointer;
  }

  button:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  button:disabled {
    cursor: not-allowed;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .mono {
    font-family: var(--mono);
  }

  .topbar {
    height: 72px;
    padding: 0 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid rgba(91, 84, 70, 0.15);
    background: rgba(245, 243, 237, 0.82);
    backdrop-filter: blur(16px);
    position: relative;
    z-index: 20;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .brand-mark {
    width: 43px;
    height: 43px;
    padding: 7px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
    border-radius: 11px;
    color: #f8f5ec;
    background: #20211e;
    box-shadow: 0 4px 12px rgba(29, 30, 26, 0.16);
  }

  .brand-mark span {
    font-family: "Songti SC", "STSong", serif;
    font-size: 15px;
    line-height: 1;
  }

  .brand-mark span:last-child {
    color: #e17a58;
    align-self: end;
  }

  .brand-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .brand-copy strong {
    font-family: "Songti SC", "STSong", serif;
    font-size: 19px;
    letter-spacing: 0.16em;
    line-height: 1.15;
  }

  .brand-copy small {
    color: var(--muted);
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.13em;
  }

  .top-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .local-chip {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 7px 11px;
    border: 1px solid #cbdacd;
    border-radius: 999px;
    color: var(--green);
    background: rgba(238, 246, 240, 0.8);
    font-size: 12px;
    font-weight: 600;
  }

  .ghost-button,
  .text-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 12px;
  }

  .ghost-button {
    padding: 8px 11px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: rgba(255, 254, 251, 0.5);
  }

  .ghost-button:hover {
    color: var(--ink);
    background: var(--paper-strong);
    border-color: #c8c2b5;
  }

  .layout {
    width: 100%;
    max-width: 1560px;
    height: calc(100vh - 72px);
    margin: 0 auto;
    padding: 18px 22px 0;
    display: grid;
    grid-template-columns: 326px minmax(0, 1fr);
    gap: 20px;
    overflow: hidden;
  }

  .panel {
    border: 1px solid var(--line);
    background: var(--paper);
    border-radius: 16px;
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.8) inset,
      0 12px 34px rgba(55, 51, 42, 0.045);
  }

  .panel-heading {
    display: flex;
    align-items: center;
    gap: 9px;
  }

  .panel-heading > div:first-child {
    display: flex;
    align-items: baseline;
    gap: 9px;
  }

  .panel-heading h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .section-index {
    color: var(--accent);
    font-family: var(--mono);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.05em;
  }

  .count-badge {
    margin-left: auto;
    min-width: 23px;
    padding: 3px 7px;
    border-radius: 999px;
    color: var(--muted);
    background: #eeece5;
    font-family: var(--mono);
    font-size: 10px;
    text-align: center;
  }

  .icon-button {
    width: 30px;
    height: 30px;
    padding: 0;
    display: inline-grid;
    place-items: center;
    border: 0;
    border-radius: 7px;
    color: var(--muted);
    background: transparent;
  }

  .icon-button:hover {
    color: var(--ink);
    background: #eeece5;
  }

  .source-panel {
    height: calc(100vh - 108px);
    padding: 17px 15px 12px;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .upload-zone {
    width: 100%;
    margin: 14px 0 13px;
    padding: 13px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 1px dashed #c9c3b6;
    border-radius: 10px;
    color: var(--ink-soft);
    background:
      repeating-linear-gradient(
        -45deg,
        transparent,
        transparent 6px,
        rgba(78, 72, 60, 0.018) 6px,
        rgba(78, 72, 60, 0.018) 12px
      ),
      #f8f6f0;
    text-align: left;
    transition:
      border-color 160ms ease,
      background 160ms ease,
      transform 160ms ease;
  }

  .upload-zone:hover,
  .upload-zone.is-dragging {
    border-color: var(--accent);
    background-color: var(--accent-soft);
  }

  .upload-zone.is-dragging {
    transform: scale(0.99);
  }

  .upload-icon {
    width: 35px;
    height: 35px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: 9px;
    color: var(--accent);
    background: #fffaf6;
    border: 1px solid #ebd3c9;
  }

  .upload-zone > span:last-child {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .upload-zone strong {
    font-size: 12px;
    font-weight: 650;
  }

  .upload-zone small {
    color: var(--faint);
    font-size: 10px;
  }

  .file-list {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    margin-right: -6px;
    padding-right: 6px;
    scrollbar-width: thin;
    scrollbar-color: #d2cdc1 transparent;
  }

  .file-row {
    margin-bottom: 5px;
    display: flex;
    align-items: center;
    border: 1px solid transparent;
    border-radius: 9px;
    transition:
      border-color 140ms ease,
      background 140ms ease;
  }

  .file-row:hover {
    background: #f4f1ea;
  }

  .file-row.is-selected {
    border-color: #e4cfc5;
    background: #fff8f4;
  }

  .file-row-main {
    flex: 1;
    min-width: 0;
    padding: 8px 3px 8px 7px;
    display: flex;
    align-items: center;
    gap: 9px;
    border: 0;
    background: transparent;
    text-align: left;
  }

  .file-kind {
    width: 31px;
    height: 34px;
    flex: none;
    display: grid;
    place-items: center;
    border: 1px solid #d9d4c9;
    border-radius: 5px 8px 5px 5px;
    color: #777267;
    background: #fffefb;
    font-family: var(--mono);
    font-size: 7.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .is-selected .file-kind {
    color: var(--accent);
    border-color: #e5cabe;
    background: #fffaf7;
  }

  .file-row-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .file-name {
    max-width: 155px;
    overflow: hidden;
    color: var(--ink-soft);
    font-size: 11.5px;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-path {
    max-width: 155px;
    overflow: hidden;
    color: var(--faint);
    font-family: var(--mono);
    font-size: 8.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .match-count {
    margin-left: auto;
    padding: 2px 6px;
    border-radius: 5px;
    color: var(--accent-strong);
    background: var(--accent-soft);
    font-family: var(--mono);
    font-size: 9px;
  }

  .match-count.is-zero {
    color: #b0ada3;
    background: #efede7;
  }

  .file-remove {
    opacity: 0;
    width: 27px;
    height: 27px;
    margin-right: 2px;
  }

  .file-row:hover .file-remove {
    opacity: 1;
  }

  .list-empty {
    padding: 38px 12px;
    color: var(--faint);
    font-size: 11px;
    line-height: 1.8;
    text-align: center;
  }

  .source-foot {
    padding: 11px 2px 1px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-top: 1px solid var(--line-soft);
  }

  .source-foot > span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--faint);
    font-size: 9.5px;
  }

  .source-foot .text-button:hover {
    color: var(--accent);
  }

  .workspace {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    position: relative;
  }

  .workspace-scroll {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    padding: 2px 5px 24px;
    scrollbar-width: thin;
    scrollbar-color: #cbc5b8 transparent;
  }

  .hero {
    min-height: 137px;
    padding: 20px 5px 20px;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 24px;
  }

  .eyebrow {
    margin: 0 0 10px;
    color: var(--accent);
    font-family: var(--mono);
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.13em;
  }

  .hero h1 {
    margin: 0;
    font-family: "Songti SC", "STSong", "Noto Serif SC", serif;
    font-size: clamp(34px, 3.3vw, 52px);
    font-weight: 500;
    line-height: 1.06;
    letter-spacing: -0.055em;
  }

  .hero h1 em {
    color: var(--accent);
    font-style: normal;
  }

  .hero-copy {
    max-width: 560px;
    margin: 12px 0 0;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.7;
  }

  .hero-stats {
    margin-bottom: 3px;
    padding: 13px 16px;
    display: flex;
    align-items: center;
    gap: 16px;
    border: 1px solid rgba(199, 192, 179, 0.72);
    border-radius: 12px;
    background: rgba(252, 250, 245, 0.58);
  }

  .hero-stats div {
    min-width: 46px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 1px;
  }

  .hero-stats strong {
    font-family: var(--mono);
    font-size: 19px;
    font-weight: 500;
    line-height: 1.2;
  }

  .hero-stats span {
    color: var(--faint);
    font-size: 8.5px;
    letter-spacing: 0.05em;
  }

  .hero-stats i {
    width: 1px;
    height: 25px;
    background: var(--line);
  }

  .rule-panel {
    padding: 16px 18px 13px;
    position: relative;
    z-index: 2;
  }

  .rule-panel .panel-heading {
    justify-content: space-between;
  }

  .mode-switch {
    padding: 2px;
    display: flex;
    gap: 1px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #f0ede6;
  }

  .mode-switch button {
    padding: 5px 9px;
    display: flex;
    align-items: center;
    gap: 5px;
    border: 0;
    border-radius: 6px;
    color: var(--muted);
    background: transparent;
    font-size: 10.5px;
    font-weight: 600;
    transition:
      color 150ms ease,
      background 150ms ease,
      box-shadow 150ms ease;
  }

  .mode-switch button.is-active {
    color: var(--ink);
    background: var(--paper-strong);
    box-shadow: 0 1px 4px rgba(55, 50, 42, 0.1);
  }

  .rule-inputs {
    margin-top: 14px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 26px minmax(0, 1fr);
    align-items: end;
    gap: 8px;
  }

  .field {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .field-label {
    min-height: 14px;
    display: flex;
    align-items: baseline;
    gap: 7px;
    color: var(--muted);
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
  }

  .field-label em {
    color: var(--faint);
    font-family: var(--mono);
    font-size: 8px;
    font-style: normal;
    font-weight: 400;
    letter-spacing: 0;
  }

  .rule-input {
    width: 100%;
    height: 37px;
    padding: 0 11px;
    border: 1px solid #d7d2c7;
    border-radius: 7px;
    color: var(--ink);
    background: var(--paper-strong);
    font-size: 11.5px;
    transition:
      border-color 140ms ease,
      box-shadow 140ms ease;
  }

  .rule-input::placeholder {
    color: #b7b3a8;
  }

  .rule-input:hover {
    border-color: #beb7a9;
  }

  .rule-input:focus {
    border-color: var(--accent);
    outline: none;
    box-shadow: 0 0 0 3px rgba(196, 81, 53, 0.09);
  }

  .rule-arrow {
    height: 37px;
    display: grid;
    place-items: center;
    color: #aaa598;
  }

  .rule-options {
    margin-top: 11px;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 7px 16px;
  }

  .check-option,
  .file-check {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 10px;
    cursor: pointer;
    user-select: none;
  }

  .check-option input,
  .file-check input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .fake-check {
    width: 15px;
    height: 15px;
    display: inline-grid;
    place-items: center;
    border: 1px solid #cfc9bd;
    border-radius: 4px;
    color: transparent;
    background: #fff;
    transition:
      color 130ms ease,
      background 130ms ease,
      border-color 130ms ease;
  }

  .check-option input:checked + .fake-check {
    color: #fff;
    border-color: var(--ink);
    background: var(--ink);
  }

  .context-toggle {
    margin-left: auto;
    color: var(--ink-soft);
  }

  .context-toggle input:checked + .fake-check {
    border-color: var(--accent);
    background: var(--accent);
  }

  .context-fields {
    margin-top: 10px;
    padding: 11px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    border: 1px solid #e8ddd4;
    border-radius: 8px;
    background: #fdf9f5;
  }

  .rule-footnote {
    margin-top: 10px;
    padding-top: 9px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-top: 1px solid var(--line-soft);
    color: var(--faint);
    font-family: var(--mono);
    font-size: 8.5px;
  }

  .rule-footnote span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .rule-footnote span:first-child {
    color: #7b867b;
  }

  .rule-error {
    margin-top: 10px;
    padding: 8px 10px;
    display: flex;
    align-items: center;
    gap: 7px;
    border: 1px solid #e8c9c0;
    border-radius: 7px;
    color: #9a3a24;
    background: #fdf0eb;
    font-size: 10px;
  }

  .preview-panel {
    margin-top: 16px;
    padding: 16px 18px 18px;
  }

  .preview-section-head {
    margin-bottom: 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .preview-summary {
    display: flex;
    align-items: center;
    gap: 13px;
  }

  .preview-summary > span {
    color: var(--faint);
    font-size: 9.5px;
  }

  .text-button.strong {
    padding: 5px 9px;
    border: 1px solid var(--line);
    border-radius: 6px;
    color: var(--ink-soft);
    background: #f6f3ec;
  }

  .text-button.strong:hover:not(:disabled) {
    border-color: #bdb5a6;
    background: #fffefa;
  }

  .text-button.strong:disabled {
    opacity: 0.42;
  }

  .preview-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .preview-card {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--paper-strong);
    transition:
      border-color 150ms ease,
      box-shadow 150ms ease;
  }

  .preview-card.is-checked {
    border-color: #d9c7bc;
    box-shadow: 0 2px 8px rgba(75, 59, 45, 0.035);
  }

  .preview-head {
    min-height: 51px;
    padding: 8px 10px 8px 12px;
    display: flex;
    align-items: center;
    gap: 9px;
    border-bottom: 1px solid #efebe3;
    background: #fcfbf7;
  }

  .file-check .fake-check {
    width: 17px;
    height: 17px;
    border-radius: 5px;
  }

  .file-check input:checked + .fake-check {
    color: #fff;
    border-color: var(--accent);
    background: var(--accent);
  }

  .applied-symbol {
    width: 18px;
    height: 18px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: var(--green);
    background: var(--green-soft);
  }

  .preview-kind {
    width: 30px;
    height: 32px;
    display: grid;
    place-items: center;
    border: 1px solid #ddd8cd;
    border-radius: 5px 7px 5px 5px;
    color: #797469;
    background: #fff;
    font-family: var(--mono);
    font-size: 7px;
    font-weight: 700;
  }

  .preview-title {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .preview-title strong {
    overflow: hidden;
    font-size: 11.5px;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .preview-title span {
    overflow: hidden;
    color: var(--faint);
    font-family: var(--mono);
    font-size: 8.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .change-badge {
    flex: none;
    margin-left: auto;
    padding: 3px 7px;
    border-radius: 5px;
    color: var(--accent-strong);
    background: var(--accent-soft);
    font-size: 9px;
    font-weight: 650;
  }

  .change-badge.applied {
    color: var(--green);
    background: var(--green-soft);
  }

  .collapse-button {
    width: 27px;
    height: 27px;
    flex: none;
  }

  .collapse-button svg {
    transition: transform 160ms ease;
  }

  .collapse-button.is-closed svg {
    transform: rotate(-90deg);
  }

  .match-list {
    padding: 2px 12px 3px 14px;
  }

  .match {
    padding: 10px 0 10px 0;
    display: grid;
    grid-template-columns: 23px 47px minmax(0, 1fr);
    align-items: start;
    gap: 7px;
    border-bottom: 1px solid #f0ece4;
  }

  .match:last-child {
    border-bottom: 0;
  }

  .match-number {
    padding-top: 3px;
    color: var(--faint);
    font-family: var(--mono);
    font-size: 8.5px;
  }

  .match-position {
    margin-top: 2px;
    padding: 3px 4px;
    border-radius: 4px;
    color: #8b8578;
    background: #f2efe8;
    font-family: var(--mono);
    font-size: 8px;
    text-align: center;
  }

  .diff-lines {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .diff-line {
    min-width: 0;
    display: flex;
    align-items: flex-start;
    gap: 7px;
    border-radius: 5px;
    font-family: var(--mono);
    font-size: 10.5px;
    line-height: 1.65;
  }

  .diff-line.before {
    color: #6e6960;
    background: #fcf7f4;
  }

  .diff-line.after {
    color: #315c4b;
    background: #f1f8f3;
  }

  .diff-sign {
    width: 18px;
    flex: none;
    align-self: stretch;
    display: grid;
    place-items: center;
    border-radius: 5px 0 0 5px;
    font-size: 12px;
    font-weight: 600;
  }

  .before .diff-sign {
    color: #b85e48;
    background: #f7e8e1;
  }

  .after .diff-sign {
    color: var(--green);
    background: #e1f0e6;
  }

  .diff-line code {
    min-width: 0;
    padding: 4px 8px 4px 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .diff-line mark {
    padding: 1px 2px;
    border-radius: 3px;
    color: #8e3521;
    background: #f4d4c9;
    text-decoration: line-through;
    text-decoration-color: rgba(142, 53, 33, 0.5);
  }

  .diff-line.after mark {
    color: #1f6148;
    background: #cfe8d9;
    text-decoration: none;
  }

  .diff-line.after mark.empty-mark {
    color: #7a776f;
    background: #e8e5dd;
    font-style: italic;
  }

  .applied-note {
    padding: 13px 16px;
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--green);
    background: #f6faf7;
    font-size: 10.5px;
    line-height: 1.5;
  }

  .applied-note svg {
    flex: none;
  }

  .preview-empty {
    padding: 45px 20px 51px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .empty-orbit {
    width: 52px;
    height: 52px;
    display: grid;
    place-items: center;
    border: 1px dashed #cfc8ba;
    border-radius: 50%;
    color: #9b9487;
    background: #f6f3eb;
    box-shadow: 0 0 0 8px #faf8f3;
  }

  .preview-empty h3 {
    margin: 18px 0 5px;
    font-size: 12.5px;
    font-weight: 650;
  }

  .preview-empty p {
    max-width: 370px;
    margin: 0;
    color: var(--faint);
    font-size: 10.5px;
    line-height: 1.65;
  }

  .action-bar {
    flex: none;
    min-height: 67px;
    padding: 10px 12px 10px 17px;
    display: flex;
    align-items: center;
    gap: 20px;
    border: 1px solid #d3cdc0;
    border-radius: 13px;
    background: rgba(252, 250, 245, 0.94);
    box-shadow:
      0 8px 28px rgba(50, 45, 36, 0.09),
      0 1px 0 #fff inset;
    backdrop-filter: blur(12px);
    margin: 0 4px 14px;
  }

  .output-name {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .output-label {
    color: var(--faint);
    font-family: var(--mono);
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.1em;
  }

  .output-name label {
    min-width: 0;
    display: flex;
    align-items: center;
    color: var(--ink-soft);
    font-family: var(--mono);
    font-size: 11px;
  }

  .output-name input {
    width: min(190px, 18vw);
    padding: 3px 0;
    border: 0;
    border-bottom: 1px solid transparent;
    color: var(--ink-soft);
    background: transparent;
    font-family: var(--mono);
    font-size: 11px;
  }

  .output-name input:hover,
  .output-name input:focus {
    border-bottom-color: #bdb6a8;
    outline: 0;
  }

  .output-name label > span {
    color: var(--faint);
  }

  .action-summary {
    margin-left: auto;
    color: var(--muted);
    font-size: 10px;
    white-space: nowrap;
  }

  .action-summary strong {
    color: var(--ink);
    font-family: var(--mono);
    font-size: 12px;
    font-weight: 600;
  }

  .action-summary span {
    margin: 0 4px;
    color: var(--faint);
  }

  .confirm-button {
    min-width: 172px;
    min-height: 43px;
    padding: 0 15px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    border: 1px solid #1d1e1a;
    border-radius: 8px;
    color: #fffdf7;
    background: var(--ink);
    font-size: 11.5px;
    font-weight: 650;
    box-shadow: 0 4px 12px rgba(32, 33, 30, 0.18);
    transition:
      background 150ms ease,
      transform 150ms ease,
      opacity 150ms ease;
  }

  .confirm-button svg:last-child {
    margin-left: 2px;
    transition: transform 160ms ease;
  }

  .confirm-button:hover:not(:disabled) {
    background: var(--accent-strong);
    transform: translateY(-1px);
  }

  .confirm-button:hover:not(:disabled) svg:last-child {
    transform: translateX(2px);
  }

  .confirm-button:disabled {
    color: #f5f1e7;
    background: #b9b5aa;
    border-color: #b9b5aa;
    box-shadow: none;
    opacity: 0.75;
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: 88px;
    z-index: 100;
    max-width: min(520px, calc(100vw - 30px));
    padding: 10px 14px 10px 10px;
    display: flex;
    align-items: center;
    gap: 9px;
    border: 1px solid #d3cec2;
    border-radius: 9px;
    color: var(--ink-soft);
    background: #fffefa;
    box-shadow: 0 12px 35px rgba(40, 37, 30, 0.16);
    font-size: 11px;
    transform: translateX(-50%);
    animation: toast-in 220ms ease both;
  }

  .toast-icon {
    width: 23px;
    height: 23px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: #fff;
    background: var(--green);
  }

  .toast.error .toast-icon {
    background: var(--accent);
  }

  .toast.neutral .toast-icon {
    background: #77736a;
  }

  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translate(-50%, 8px);
    }
  }

  @media (max-width: 1080px) {
    .layout {
      grid-template-columns: 285px minmax(0, 1fr);
      padding-inline: 15px;
      gap: 14px;
    }

    .hero-stats {
      display: none;
    }

    .file-name,
    .file-path {
      max-width: 125px;
    }

    .action-summary {
      display: none;
    }

    .output-name input {
      width: 150px;
    }
  }

  @media (max-width: 760px) {
    .topbar {
      height: 64px;
      padding: 0 15px;
    }

    .brand-copy small,
    .local-chip,
    .ghost-button {
      display: none;
    }

    .layout {
      height: auto;
      min-height: calc(100vh - 64px);
      padding: 12px;
      display: flex;
      flex-direction: column;
      overflow: visible;
    }

    .source-panel {
      height: auto;
      max-height: 330px;
    }

    .workspace {
      overflow: visible;
    }

    .workspace-scroll {
      overflow: visible;
      padding-bottom: 14px;
    }

    .hero {
      min-height: auto;
      padding: 15px 3px 21px;
    }

    .hero-copy {
      font-size: 11px;
    }

    .rule-panel,
    .preview-panel {
      padding: 14px;
    }

    .rule-inputs {
      grid-template-columns: 1fr;
    }

    .rule-arrow {
      height: 17px;
      transform: rotate(90deg);
    }

    .context-fields {
      grid-template-columns: 1fr;
    }

    .rule-options {
      gap: 9px 12px;
    }

    .context-toggle {
      margin-left: 0;
    }

    .preview-section-head {
      align-items: flex-start;
      flex-direction: column;
      gap: 9px;
    }

    .preview-summary {
      width: 100%;
      justify-content: space-between;
    }

    .match {
      grid-template-columns: 20px minmax(0, 1fr);
    }

    .match-position {
      display: none;
    }

    .preview-title span {
      max-width: 44vw;
    }

    .action-bar {
      position: sticky;
      bottom: 8px;
      z-index: 10;
      margin: 0;
      padding: 9px;
      gap: 8px;
    }

    .output-name {
      display: none;
    }

    .confirm-button {
      width: 100%;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      scroll-behavior: auto !important;
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
`;
