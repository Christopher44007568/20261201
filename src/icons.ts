import { html, svg, type TemplateResult } from "lit";

export type IconName =
  | "upload"
  | "folder"
  | "file"
  | "close"
  | "chevron"
  | "lock"
  | "check"
  | "arrow"
  | "spark"
  | "download"
  | "trash"
  | "plus"
  | "code"
  | "text"
  | "warning"
  | "reset"
  | "layers";

const paths: Record<IconName, TemplateResult> = {
  upload: html`<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" /><path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />`,
  folder: html`<path d="M3.5 7.5h6l2-2h9v13h-17z" /><path d="M3.5 10h17" />`,
  file: html`<path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4M9 12h6M9 16h6" />`,
  close: html`<path d="m6 6 12 12M18 6 6 18" />`,
  chevron: html`<path d="m8 10 4 4 4-4" />`,
  lock: html`<rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10" />`,
  check: html`<path d="m5 12.5 4.5 4.5L19 7" />`,
  arrow: html`<path d="M5 12h14m-5-5 5 5-5 5" />`,
  spark: html`<path d="m12 2 1.4 5.1L18 9l-4.6 1.9L12 16l-1.4-5.1L6 9l4.6-1.9z" /><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z" />`,
  download: html`<path d="M12 4v11m0 0 4-4m-4 4-4-4" /><path d="M5 18.5h14" />`,
  trash: html`<path d="M5 7h14M9 7V4.5h6V7m-7 0 1 13h6l1-13" /><path d="M10 11v5M14 11v5" />`,
  plus: html`<path d="M12 5v14M5 12h14" />`,
  code: html`<path d="m8.5 8-4 4 4 4M15.5 8l4 4-4 4M13.5 5l-3 14" />`,
  text: html`<path d="M5 6h14M5 11h10M5 16h14M5 20h8" />`,
  warning: html`<path d="m12 3 10 18H2z" /><path d="M12 9v5M12 17.5v.5" />`,
  reset: html`<path d="M4 10a8 8 0 1 1 2 7" /><path d="M4 4v6h6" />`,
  layers: html`<path d="m12 3 9 5-9 5-9-5z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" />`,
};

export function icon(name: IconName, size = 18): TemplateResult {
  return svg`<svg
    width=${size}
    height=${size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >${paths[name]}</svg>`;
}
