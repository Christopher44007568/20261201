import { WorkbenchApp } from './ui/app.js';

const refs = {
  ruleList: document.querySelector<HTMLElement>('#rule-list')!,
  ruleEditor: document.querySelector<HTMLElement>('#rule-editor')!,
  corpus: document.querySelector<HTMLElement>('#corpus-panel')!,
  results: document.querySelector<HTMLElement>('#results-panel')!,
  toolbar: document.querySelector<HTMLElement>('#toolbar')!,
  status: document.querySelector<HTMLElement>('#status')!,
};

new WorkbenchApp(refs).init();
