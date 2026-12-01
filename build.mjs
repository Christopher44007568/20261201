import { createRequire } from "node:module";
import { existsSync } from "node:fs";

const require = createRequire(import.meta.url);

const candidates = [
  "typescript",
  "/mnt/d/software/Trae CN/resources/app/extensions/node_modules/typescript/lib/typescript.js",
];

let ts = null;
for (const candidate of candidates) {
  try {
    ts = require(candidate);
    break;
  } catch {
    /* try next */
  }
}
if (!ts) {
  console.error("未找到 TypeScript 编译器，请 npm install typescript 或配置候选路径。");
  process.exit(1);
}

const configFile = ts.readConfigFile("tsconfig.json", ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, process.cwd());

const program = ts.createProgram(parsed.fileNames, parsed.options);
const emitResult = program.emit();
const diagnostics = ts.getPreEmitDiagnostics(program).concat(emitResult.diagnostics);

for (const diagnostic of diagnostics) {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
  if (diagnostic.file && diagnostic.start !== undefined) {
    const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
    console.error(`${diagnostic.file.fileName}:${line + 1}:${character + 1} - ${message}`);
  } else {
    console.error(message);
  }
}

if (diagnostics.some((d) => d.category === ts.DiagnosticCategory.Error) || emitResult.emitSkipped) {
  console.error("编译失败。");
  process.exit(1);
}
console.log(`编译完成：${parsed.fileNames.length} 个源文件 → ${parsed.options.outDir}/`);
