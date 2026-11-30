import { html, type TemplateResult } from 'lit';

const paths: Record<string, TemplateResult> = {
  branch: html`<circle cx="6" cy="5" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="6" cy="19" r="2.2"/><path d="M6 7.2v9.6M8.2 5h2.4A5.4 5.4 0 0 1 16 10.4V15"/><path d="m13.5 12.5 2.5 2.7 2.5-2.7"/>`,
  book: html`<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 11h5"/>`,
  layers: html`<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>`,
  history: html`<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>`,
  settings: html`<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21h-4v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3v-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.5V3h4v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1v4h-.1a1.7 1.7 0 0 0-1.5 1z"/>`,
  plus: html`<path d="M12 5v14M5 12h14"/>`,
  more: html`<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>`,
  chevronDown: html`<path d="m7 9 5 5 5-5"/>`,
  chevronRight: html`<path d="m9 7 5 5-5 5"/>`,
  eye: html`<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>`,
  compare: html`<path d="M8 4H4v16h4M16 4h4v16h-4M12 3v18M6 8h0M18 8h0"/>`,
  download: html`<path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 19h16"/>`,
  check: html`<path d="m5 12 4.3 4.3L19 6.5"/>`,
  checkCircle: html`<circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.6L16.5 9"/>`,
  warning: html`<path d="M10.3 4.1 2.6 18a2 2 0 0 0 1.8 3h15.2a2 2 0 0 0 1.8-3L13.7 4.1a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>`,
  trash: html`<path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6"/>`,
  close: html`<path d="m6 6 12 12M18 6 6 18"/>`,
  drag: html`<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>`,
  paragraph: html`<path d="M4 6h16M4 11h16M4 16h10"/>`,
  steps: html`<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h1M4 12h1M4 18h1"/>`,
  callout: html`<path d="M4 5h16v12H8l-4 4z"/><path d="M8 9h8M8 13h5"/>`,
  condition: html`<path d="M4 6h5l3 3h8M4 12h7M4 18h5l3-3h8"/><circle cx="4" cy="6" r="1.2"/><circle cx="4" cy="12" r="1.2"/><circle cx="4" cy="18" r="1.2"/><circle cx="20" cy="9" r="1.2"/><circle cx="20" cy="15" r="1.2"/>`,
  sparkles: html`<path d="m12 3 1.3 4.2L17.5 8.5l-4.2 1.3L12 14l-1.3-4.2-4.2-1.3 4.2-1.3z"/><path d="m18.5 14 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8zM5 14l.6 1.9 1.9.6-1.9.6L5 19l-.6-1.9-1.9-.6 1.9-.6z"/>`,
  search: html`<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>`,
  arrowLeft: html`<path d="M19 12H5m0 0 6-6m-6 6 6 6"/>`,
  arrowUpRight: html`<path d="M7 17 17 7M8 7h9v9"/>`,
  model: html`<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 9h8v6H8zM9 4V2M15 4V2M9 22v-2M15 22v-2M4 9H2M4 15H2M22 9h-2M22 15h-2"/>`,
  undo: html`<path d="M9 7 4 12l5 5"/><path d="M4 12h9a6 6 0 0 1 6 6v1"/>`,
  save: html`<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>`,
  chart: html`<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>`,
  users: html`<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2"/><path d="M16 15a5 5 0 0 1 5 4"/>`,
  filter: html`<path d="M3 5h18l-7 8v6l-4 2v-8z"/>`,
  lock: html`<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>`,
  bell: html`<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>`,
};

export const icon = (name: keyof typeof paths, size = 18, stroke = 1.7) =>
  html`<svg
    width=${size}
    height=${size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width=${stroke}
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    ${paths[name]}
  </svg>`;
