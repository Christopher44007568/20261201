export const appStyles = `
  :host {
    display: block;
    height: 100vh;
    min-height: 100vh;
    overflow: hidden;
    color: #292d27;
    background: #f3f0e8;
    font-family: "IBM Plex Sans", "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  * { box-sizing: border-box; }
  button, input { font: inherit; }
  button { color: inherit; }
  .app {
    display: flex;
    height: 100%;
    min-height: 100vh;
    flex-direction: column;
    overflow: hidden;
    background:
      radial-gradient(circle at 16% 0%, rgb(255 255 255 / 55%), transparent 25%),
      #f3f0e8;
  }
  .topbar {
    position: relative;
    z-index: 10;
    display: grid;
    flex: 0 0 58px;
    grid-template-columns: 230px minmax(0, 1fr) auto;
    align-items: center;
    min-height: 58px;
    padding: 0 19px 0 18px;
    border-bottom: 1px solid #dfdcd1;
    background: rgb(249 247 241 / 92%);
    backdrop-filter: blur(10px);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
  }
  .logo {
    display: grid;
    width: 31px;
    height: 31px;
    place-items: center;
    border-radius: 8px;
    color: #f1f2e8;
    background: #334b38;
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 8%);
  }
  .brand-name {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .brand-cn {
    color: #29332a;
    font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.12em;
    line-height: 1.15;
  }
  .brand-en {
    color: #93968c;
    font-family: "IBM Plex Mono", monospace;
    font-size: 6.5px;
    font-weight: 600;
    letter-spacing: 0.19em;
  }
  .breadcrumb {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
    color: #92958b;
    font-size: 10px;
  }
  .breadcrumb .slash { color: #c4c3b8; }
  .breadcrumb strong {
    overflow: hidden;
    max-width: 280px;
    color: #5c6258;
    font-weight: 550;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .top-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .local-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 27px;
    padding: 0 9px;
    border: 1px solid #d7dfd3;
    border-radius: 999px;
    color: #526a55;
    background: #eef3eb;
    font-size: 9px;
    font-weight: 550;
    white-space: nowrap;
  }
  .local-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #5f825f;
    box-shadow: 0 0 0 2px rgb(95 130 95 / 14%);
  }
  .top-icon {
    display: grid;
    width: 29px;
    height: 29px;
    place-items: center;
    border: 1px solid transparent;
    border-radius: 6px;
    color: #777c72;
    background: transparent;
    cursor: pointer;
  }
  .top-icon:hover {
    border-color: #e0ddd2;
    color: #3f5845;
    background: #fffefb;
  }
  .avatar {
    display: grid;
    width: 28px;
    height: 28px;
    margin-left: 3px;
    place-items: center;
    border: 1px solid #d3cfc3;
    border-radius: 50%;
    color: #5e685c;
    background: #e8e5dc;
    font-family: "Noto Serif SC", "Songti SC", serif;
    font-size: 9px;
    font-weight: 600;
  }
  .workspace {
    display: grid;
    flex: 1;
    min-height: 0;
    grid-template-columns: 230px minmax(0, 1fr) 420px;
  }
  .sidebar {
    display: flex;
    min-height: 0;
    flex-direction: column;
    overflow: auto;
    padding: 22px 14px 16px;
    border-right: 1px solid #dedbd0;
    background: rgb(246 243 236 / 86%);
    scrollbar-width: none;
  }
  .sidebar::-webkit-scrollbar { display: none; }
  .side-kicker {
    margin: 0 8px 8px;
    color: #a0a197;
    font: 700 7.5px/1.3 "IBM Plex Mono", monospace;
    letter-spacing: 0.16em;
  }
  .nav { display: flex; flex-direction: column; gap: 2px; }
  .nav-btn {
    position: relative;
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    height: 35px;
    padding: 0 9px;
    border: 1px solid transparent;
    border-radius: 6px;
    color: #74796f;
    background: transparent;
    font-size: 10.5px;
    text-align: left;
    cursor: pointer;
  }
  .nav-btn:hover { color: #3d4d41; background: #eeece4; }
  .nav-btn.active {
    color: #334c3b;
    border-color: #d8ded3;
    background: #e9eee5;
    font-weight: 600;
  }
  .nav-btn.active::before {
    position: absolute;
    top: 9px;
    bottom: 9px;
    left: -1px;
    width: 2px;
    border-radius: 0 2px 2px 0;
    background: #46654c;
    content: "";
  }
  .nav-icon {
    display: grid;
    width: 18px;
    place-items: center;
    color: #828a7e;
  }
  .nav-btn.active .nav-icon { color: #426049; }
  .nav-count {
    display: inline-grid;
    min-width: 18px;
    height: 17px;
    margin-left: auto;
    padding: 0 4px;
    place-items: center;
    border-radius: 5px;
    color: #92958b;
    background: #e6e3da;
    font: 600 8px/1 "IBM Plex Mono", monospace;
  }
  .nav-count.alert { color: #915d1e; background: #f2e2c2; }
  .side-rule {
    height: 1px;
    margin: 18px 8px;
    background: #e3e0d6;
  }
  .side-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0 8px 8px;
    color: #999c91;
    font-size: 8.5px;
  }
  .side-heading span:first-child { font-weight: 650; }
  .side-heading span:last-child {
    font-family: "IBM Plex Mono", monospace;
    font-size: 7px;
  }
  .collection-list { display: flex; flex-direction: column; gap: 1px; }
  .collection {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 9px;
    color: #7f8379;
    font-size: 9.5px;
  }
  .collection-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--dot, #879b83);
  }
  .collection span:last-child {
    margin-left: auto;
    color: #a9aaa1;
    font: 7.5px/1 "IBM Plex Mono", monospace;
  }
  .manuscript-card {
    margin: 0 2px;
    padding: 11px;
    border: 1px solid #dedbd0;
    border-radius: 7px;
    background: #fbfaf5;
    cursor: pointer;
    transition: border-color 120ms ease, box-shadow 120ms ease;
  }
  .manuscript-card:hover {
    border-color: #bfc7ba;
    box-shadow: 0 6px 18px rgb(52 48 36 / 5%);
  }
  .manuscript-type {
    margin-bottom: 6px;
    color: #9b9d93;
    font: 700 7px/1.3 "IBM Plex Mono", monospace;
    letter-spacing: 0.1em;
  }
  .manuscript-title {
    color: #3c423a;
    font-family: "Noto Serif SC", "Songti SC", serif;
    font-size: 11.5px;
    font-weight: 650;
    line-height: 1.55;
  }
  .manuscript-meta {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-top: 7px;
    color: #96998f;
    font-size: 7.5px;
  }
  .manuscript-meta i {
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: #b7b8ae;
  }
  .side-spacer { flex: 1; min-height: 22px; }
  .privacy {
    margin: 0 2px;
    padding: 12px;
    border: 1px solid #d9dfd4;
    border-radius: 7px;
    background: linear-gradient(145deg, #f1f4ed, #f8f8f2);
  }
  .privacy-head {
    display: flex;
    align-items: center;
    gap: 6px;
    color: #4d6551;
    font-size: 8.5px;
    font-weight: 650;
  }
  .privacy p {
    margin: 6px 0 0;
    color: #8b9186;
    font-size: 7.5px;
    line-height: 1.65;
  }
  .main {
    display: flex;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
    background:
      linear-gradient(90deg, rgb(255 255 255 / 12%), transparent 30%),
      #eeebe3;
  }
  .main-head {
    display: flex;
    flex: 0 0 auto;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    min-height: 79px;
    padding: 17px 27px 14px;
    border-bottom: 1px solid rgb(218 214 202 / 70%);
  }
  .main-kicker {
    margin-bottom: 5px;
    color: #9a9c92;
    font: 700 7.5px/1.4 "IBM Plex Mono", monospace;
    letter-spacing: 0.15em;
  }
  .main-title {
    margin: 0;
    color: #30372f;
    font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
    font-size: 17px;
    font-weight: 650;
    line-height: 1.35;
    letter-spacing: 0.01em;
  }
  .main-sub {
    margin: 3px 0 0;
    color: #888c81;
    font-size: 9px;
  }
  .main-status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-bottom: 2px;
  }
  .status-summary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 27px;
    padding: 0 9px;
    border: 1px solid #d6ddd4;
    border-radius: 999px;
    color: #4c6652;
    background: #f4f7f0;
    font-size: 8.5px;
  }
  .status-summary.alert {
    border-color: #e5cc9c;
    color: #8d5c1c;
    background: #fbf3e3;
  }
  .status-summary i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #5e7d60;
  }
  .status-summary.alert i { background: #b77b2c; }
  .saved-label {
    color: #a0a297;
    font-size: 8px;
  }
  .doc-scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 23px 28px 50px;
    scrollbar-color: #cbc6b9 transparent;
    scrollbar-width: thin;
  }
  .paper {
    position: relative;
    width: min(690px, 100%);
    min-height: 690px;
    margin: 0 auto;
    padding: 41px 55px 44px;
    border: 1px solid #ded9cd;
    border-radius: 2px;
    background:
      linear-gradient(rgb(255 255 255 / 72%), rgb(255 255 255 / 0%) 100px),
      #fcfbf7;
    box-shadow: 0 14px 45px rgb(54 49 37 / 8%);
  }
  .paper::before {
    position: absolute;
    inset: 7px;
    border: 1px solid rgb(221 216 205 / 45%);
    pointer-events: none;
    content: "";
  }
  .paper-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: #9d9d93;
    font: 600 7px/1 "IBM Plex Mono", monospace;
    letter-spacing: 0.14em;
  }
  .paper-top span:last-child { letter-spacing: 0.06em; }
  .paper h1 {
    margin: 34px 0 8px;
    color: #292e27;
    font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
    font-size: clamp(24px, 2.2vw, 30px);
    font-weight: 650;
    line-height: 1.38;
    letter-spacing: 0.02em;
  }
  .paper-subtitle {
    margin: 0;
    color: #8c8f84;
    font-family: "Noto Serif SC", "Songti SC", serif;
    font-size: 11px;
    letter-spacing: 0.06em;
  }
  .paper-byline {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-top: 19px;
    color: #8c9085;
    font-size: 8.5px;
  }
  .paper-byline strong {
    color: #586055;
    font-weight: 600;
  }
  .byline-rule {
    width: 22px;
    height: 1px;
    background: #cfcbbf;
  }
  .title-rule {
    display: flex;
    align-items: center;
    gap: 9px;
    margin: 25px 0 27px;
    color: #b3b2a7;
  }
  .title-rule::before,
  .title-rule::after {
    flex: 1;
    height: 1px;
    background: #e5e1d6;
    content: "";
  }
  .title-rule span {
    width: 4px;
    height: 4px;
    border: 1px solid #b4b7ab;
    transform: rotate(45deg);
  }
  .paragraph {
    position: relative;
    margin: 0 0 18px;
    color: #43483f;
    font-family: "Noto Serif SC", "Songti SC", "STSong", Georgia, serif;
    font-size: 13px;
    line-height: 2.05;
    text-align: justify;
  }
  .paragraph:first-of-type::first-letter {
    float: left;
    margin: 7px 5px 0 0;
    color: #394d3d;
    font-size: 31px;
    font-weight: 650;
    line-height: 0.8;
  }
  .paragraph::after {
    position: absolute;
    inset: -5px -11px;
    z-index: -1;
    border-radius: 4px;
    background: transparent;
    content: "";
    transition: background 240ms ease;
  }
  .paragraph.flash::after {
    background: #edf1e7;
    animation: paragraphFlash 1.5s ease both;
  }
  .paper-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    margin-top: 31px;
    padding-top: 15px;
    border-top: 1px solid #e8e4d9;
    color: #a0a196;
    font-size: 7.5px;
  }
  .paper-foot span:first-child {
    font-family: "IBM Plex Mono", monospace;
    letter-spacing: 0.08em;
  }
  .paper-foot-status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .paper-foot-status i {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #789077;
  }
  .inspector {
    min-width: 0;
    min-height: 0;
    border-left: 1px solid #ddd9ce;
    background: #fbfaf6;
    box-shadow: -8px 0 30px rgb(53 48 36 / 3%);
  }
  .inspector source-reader { height: 100%; }
  .empty-main {
    display: grid;
    flex: 1;
    place-items: center;
    padding: 40px;
  }
  .empty-main-inner {
    max-width: 340px;
    color: #90948a;
    text-align: center;
  }
  .empty-main-icon {
    display: grid;
    width: 48px;
    height: 48px;
    margin: 0 auto 13px;
    place-items: center;
    border: 1px solid #dedbd1;
    border-radius: 50%;
    color: #748073;
    background: #f7f5ef;
  }
  .empty-main h3 {
    margin: 0 0 6px;
    color: #535a50;
    font-family: "Noto Serif SC", "Songti SC", serif;
    font-size: 14px;
    font-weight: 600;
  }
  .empty-main p {
    margin: 0;
    font-size: 9.5px;
    line-height: 1.7;
  }
  .library-scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 22px 27px 50px;
    scrollbar-color: #cbc6b9 transparent;
    scrollbar-width: thin;
  }
  .library-tools {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
  }
  .search-box {
    position: relative;
    width: min(260px, 100%);
  }
  .search-box svg {
    position: absolute;
    top: 9px;
    left: 10px;
    color: #999d92;
  }
  .search-box input {
    width: 100%;
    height: 31px;
    padding: 0 10px 0 31px;
    border: 1px solid #dbd7cc;
    border-radius: 6px;
    color: #4e554c;
    background: #fbfaf6;
    font-size: 9px;
    outline: none;
  }
  .search-box input:focus {
    border-color: #a9b7a6;
    box-shadow: 0 0 0 3px rgb(84 112 87 / 8%);
  }
  .library-hint {
    color: #9b9d93;
    font-size: 8.5px;
  }
  .library-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 11px;
  }
  .source-card {
    position: relative;
    display: flex;
    min-height: 205px;
    flex-direction: column;
    padding: 16px;
    overflow: hidden;
    border: 1px solid #dedad0;
    border-radius: 7px;
    background: #fcfbf7;
    cursor: pointer;
    transition: transform 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
  }
  .source-card::before {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    height: 2px;
    background: var(--accent, #5d755f);
    content: "";
  }
  .source-card:hover {
    border-color: #b9c4b6;
    box-shadow: 0 10px 24px rgb(48 45 33 / 7%);
    transform: translateY(-2px);
  }
  .source-card-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }
  .source-index {
    color: #b0b1a8;
    font: 500 8px/1 "IBM Plex Mono", monospace;
    letter-spacing: 0.08em;
  }
  .source-kind {
    padding: 3px 6px;
    border: 1px solid #e1ddd2;
    border-radius: 3px;
    color: #83877d;
    background: #f4f2ec;
    font-size: 7.5px;
  }
  .source-card h3 {
    margin: 15px 0 7px;
    color: #363c34;
    font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
    font-size: 14px;
    font-weight: 650;
    line-height: 1.5;
  }
  .source-card-authors {
    color: #85897e;
    font-size: 8.5px;
  }
  .source-card-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 10px;
  }
  .source-card-tags span {
    padding: 3px 5px;
    border-radius: 3px;
    color: #7e877c;
    background: #f0f2eb;
    font-size: 7px;
  }
  .source-card-foot {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-top: auto;
    padding-top: 13px;
    border-top: 1px solid #eeebe3;
    color: #969a8f;
    font-size: 7.5px;
  }
  .source-card-foot .review-flag { color: #9a6827; }
  .source-card-foot .open-arrow {
    display: grid;
    width: 21px;
    height: 21px;
    margin-left: auto;
    place-items: center;
    border: 1px solid #dedbd1;
    border-radius: 50%;
    color: #778276;
    background: #faf9f4;
  }
  .review-scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 22px 27px 50px;
    scrollbar-color: #cbc6b9 transparent;
    scrollbar-width: thin;
  }
  .review-summary {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 15px;
    padding: 14px 16px;
    border: 1px solid #e5cc9c;
    border-radius: 7px;
    color: #805c28;
    background: #fcf5e5;
  }
  .review-summary-icon {
    display: grid;
    flex: 0 0 auto;
    width: 34px;
    height: 34px;
    place-items: center;
    border-radius: 50%;
    color: #96672b;
    background: #f3e3c5;
  }
  .review-summary strong {
    display: block;
    margin-bottom: 2px;
    color: #71501f;
    font-size: 10.5px;
  }
  .review-summary span {
    font-size: 8.5px;
    line-height: 1.5;
  }
  .review-list { display: flex; flex-direction: column; gap: 9px; }
  .review-item {
    padding: 15px 16px;
    border: 1px solid #e1ddd2;
    border-radius: 7px;
    background: #fcfbf7;
  }
  .review-item-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .review-item-source {
    color: #8c9085;
    font-size: 8px;
  }
  .review-item-source strong {
    color: #4c554b;
    font-family: "Noto Serif SC", "Songti SC", serif;
    font-size: 10px;
    font-weight: 650;
  }
  .review-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 7px;
    border-radius: 999px;
    color: #936122;
    background: #f7ebd3;
    font-size: 7.5px;
    white-space: nowrap;
  }
  .review-item-quote {
    margin: 9px 0;
    color: #5d6359;
    font-family: "Noto Serif SC", "Songti SC", serif;
    font-size: 10px;
    line-height: 1.65;
  }
  .review-item-reason {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    padding: 8px 9px;
    border-radius: 4px;
    color: #8d6a36;
    background: #fbf5e9;
    font-size: 8px;
    line-height: 1.55;
  }
  .review-item-foot {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 11px;
  }
  .review-item-foot span {
    color: #999c92;
    font-size: 7.5px;
  }
  .review-action {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 27px;
    margin-left: auto;
    padding: 0 9px;
    border: 1px solid #38553f;
    border-radius: 4px;
    color: #fff;
    background: #3f6448;
    font-size: 8px;
    cursor: pointer;
  }
  .review-action:hover { background: #34573d; }
  .all-clear {
    display: grid;
    min-height: 310px;
    place-items: center;
    padding: 30px;
    border: 1px solid #d8e0d4;
    border-radius: 8px;
    color: #71806f;
    background: #f7faf4;
    text-align: center;
  }
  .all-clear-icon {
    display: grid;
    width: 46px;
    height: 46px;
    margin: 0 auto 12px;
    place-items: center;
    border-radius: 50%;
    color: #4d6c54;
    background: #e1ebdd;
  }
  .all-clear h3 {
    margin: 0 0 5px;
    color: #4b5e4e;
    font-family: "Noto Serif SC", "Songti SC", serif;
    font-size: 14px;
    font-weight: 600;
  }
  .all-clear p { margin: 0; font-size: 9px; }
  .toast-stack {
    position: fixed;
    z-index: 200;
    right: 438px;
    bottom: 20px;
    display: flex;
    width: 310px;
    flex-direction: column;
    gap: 7px;
    pointer-events: none;
  }
  .toast {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 11px 12px;
    border: 1px solid #d8ddd2;
    border-radius: 7px;
    background: #fdfcf8;
    box-shadow: 0 14px 35px rgb(35 39 31 / 16%);
    animation: toastIn 180ms ease both;
    pointer-events: auto;
  }
  .toast-icon {
    display: grid;
    flex: 0 0 auto;
    width: 23px;
    height: 23px;
    place-items: center;
    border-radius: 50%;
    color: #4f6e55;
    background: #e5eee1;
  }
  .toast.warning .toast-icon { color: #916224; background: #f6e9cf; }
  .toast.info .toast-icon { color: #526c78; background: #e5edf0; }
  .toast-title {
    color: #3f473e;
    font-size: 9.5px;
    font-weight: 650;
    line-height: 1.4;
  }
  .toast-detail {
    margin-top: 3px;
    color: #858a80;
    font-size: 8px;
    line-height: 1.5;
  }
  @keyframes paragraphFlash {
    0%, 30% { background: #e6ede0; }
    100% { background: transparent; }
  }
  @keyframes toastIn {
    from { opacity: 0; transform: translateY(7px); }
  }
  @media (max-width: 1260px) {
    .workspace { grid-template-columns: 205px minmax(0, 1fr) 390px; }
    .topbar { grid-template-columns: 205px minmax(0, 1fr) auto; }
    .paper { padding-right: 45px; padding-left: 45px; }
    .toast-stack { right: 408px; }
  }
  @media (max-width: 1080px) {
    .workspace { grid-template-columns: 72px minmax(0, 1fr) 375px; }
    .topbar { grid-template-columns: 72px minmax(0, 1fr) auto; }
    .brand-copy, .side-kicker, .side-heading, .collection-list,
    .manuscript-card, .privacy p, .privacy-head span, .breadcrumb { display: none; }
    .sidebar { padding-right: 9px; padding-left: 9px; }
    .nav-btn {
      justify-content: center;
      padding: 0;
      height: 39px;
    }
    .nav-btn > span:not(.nav-icon):not(.nav-count) { display: none; }
    .nav-count {
      position: absolute;
      top: 4px;
      right: 4px;
      min-width: 14px;
      height: 14px;
      font-size: 6.5px;
    }
    .privacy {
      display: grid;
      padding: 0;
      border: 0;
      place-items: center;
      background: transparent;
    }
    .privacy-head { gap: 0; }
    .paper { padding: 36px 38px 40px; }
    .toast-stack { right: 393px; width: 280px; }
  }
  @media (max-width: 860px) {
    :host {
      height: auto;
      overflow: visible;
    }
    .app {
      height: auto;
      overflow: visible;
    }
    .workspace {
      display: flex;
      flex-direction: column;
    }
    .sidebar {
      flex: 0 0 52px;
      flex-direction: row;
      padding: 7px 12px;
      border-right: 0;
      border-bottom: 1px solid #dedbd0;
    }
    .nav { flex-direction: row; }
    .nav-btn { width: 43px; height: 37px; }
    .side-spacer, .privacy, .side-rule { display: none; }
    .main { min-height: 600px; }
    .inspector {
      min-height: 620px;
      border-top: 1px solid #ddd9ce;
      border-left: 0;
    }
    .local-badge { display: none; }
    .toast-stack { right: 16px; bottom: 16px; }
    .library-grid { grid-template-columns: 1fr; }
  }
  @media (max-width: 580px) {
    .topbar { grid-template-columns: 1fr auto; padding: 0 13px; }
    .top-actions .top-icon { display: none; }
    .main-head { min-height: 70px; padding-right: 17px; padding-left: 17px; }
    .saved-label { display: none; }
    .doc-scroll, .library-scroll, .review-scroll { padding-right: 13px; padding-left: 13px; }
    .paper { padding: 31px 25px 35px; }
    .paper h1 { font-size: 24px; }
    .paragraph { font-size: 12.5px; }
    .main-head { align-items: center; }
    .main-status { flex-direction: column; align-items: flex-end; gap: 3px; }
  }
`;
