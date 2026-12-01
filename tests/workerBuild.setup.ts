import { rmSync } from 'node:fs';
import { build } from 'vite';

/** 一次性把浏览器 Worker 打包为 Node 可加载的 ESM，供生命周期测试启动真实线程 */
export default async function setup(): Promise<void> {
  const outDir = new URL('../.wbuild/', import.meta.url).pathname;
  rmSync(outDir, { recursive: true, force: true });
  await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      lib: {
        entry: new URL('../src/worker/stream.worker.ts', import.meta.url).pathname,
        formats: ['es'],
        fileName: () => 'stream.worker.mjs',
      },
      outDir,
      target: 'es2022',
      sourcemap: false,
    },
  });
}
