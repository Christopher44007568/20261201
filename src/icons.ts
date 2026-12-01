import { svg, type SVGTemplateResult } from 'lit';

function base(paths: SVGTemplateResult, size = 18): SVGTemplateResult {
  return svg`
    <svg viewBox="0 0 24 24" width=${size} height=${size} aria-hidden="true"
      fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

export const icons = {
  archive: (size = 18) => base(svg`
    <path d="M4 7.5h16v12H4z"/><path d="M3 4.5h18v3H3z"/>
    <path d="M10 11h4"/><path d="M10 15h4"/>`, size),
  folder: (size = 18) => base(svg`
    <path d="M3 6.5h7l2 2h9v10H3z"/><path d="M3 6.5v12"/>`, size),
  folderOpen: (size = 18) => base(svg`
    <path d="M3 8h7l2 2h9l-3 9H3z"/><path d="M3 8v9"/>`, size),
  file: (size = 18) => base(svg`
    <path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4"/><path d="M9 13h6M9 17h4"/>`, size),
  search: (size = 18) => base(svg`
    <circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>`, size),
  chevron: (size = 16) => base(svg`<path d="m9 6 6 6-6 6"/>`, size),
  download: (size = 18) => base(svg`
    <path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 17v3h16v-3"/>`, size),
  upload: (size = 18) => base(svg`
    <path d="M12 16V4m0 0 4 4m-4-4L8 8"/><path d="M4 17v3h16v-3"/>`, size),
  shield: (size = 18) => base(svg`
    <path d="M12 3 20 6v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z"/>
    <path d="m8.5 12 2.2 2.2 4.8-4.8"/>`, size),
  x: (size = 18) => base(svg`<path d="m6 6 12 12M18 6 6 18"/>`, size),
  hash: (size = 18) => base(svg`
    <path d="M9 3 7 21M17 3l-2 18M3 9h18M2 15h18"/>`, size),
  check: (size = 18) => base(svg`<path d="m4 12 5 5L20 6"/>`, size),
  alert: (size = 18) => base(svg`
    <path d="M12 3 22 21H2z"/><path d="M12 9v5"/><circle cx="12" cy="18" r=".8" fill="currentColor"/>`, size),
  info: (size = 18) => base(svg`
    <circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r=".8" fill="currentColor"/>`, size),
  copy: (size = 16) => base(svg`
    <rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>`, size),
  arrowLeft: (size = 16) => base(svg`<path d="m15 18-6-6 6-6"/>`, size),
  arrowRight: (size = 16) => base(svg`<path d="m9 18 6-6-6-6"/>`, size),
};
