// @ts-nocheck
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFileSync } from 'node:fs';
const data = new Uint8Array(readFileSync('artifacts/print-output.pdf'));
const doc = await getDocument({ data }).promise;
console.log('PDF pages:', doc.numPages);
for (let index = 1; index <= doc.numPages; index += 1) {
  const pdfPage = await doc.getPage(index);
  const content = await pdfPage.getTextContent();
  const text = content.items.map((item) => item.str).join('');
  const hasHeader = text.includes('订单编号') && text.includes('客户名称');
  const hasPinColumn = text.includes('固定');
  const orderMatches = text.match(/SO-2026-\d+/g) ?? [];
  console.log(`page ${index}: header=${hasHeader} pinColumn=${hasPinColumn} rows~${orderMatches.length} first=${orderMatches[0] ?? '-'} last=${orderMatches[orderMatches.length - 1] ?? '-'}`);
}
