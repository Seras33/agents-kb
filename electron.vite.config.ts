import { resolve } from 'path';
import type { Plugin } from 'vite';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';

/**
 * Vite adds `crossorigin` on built script/link tags. With `BrowserWindow.loadFile()`
 * the page URL is `file://`; module scripts with `crossorigin` use CORS and often
 * fail to load from `file://`, leaving a blank white window in packaged apps.
 */
function stripCrossoriginInBuiltHtml(): Plugin {
  return {
    name: 'electron-renderer-strip-crossorigin',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace(/\s+crossorigin(?:=["'][^"']*["'])?/gi, '');
      },
    },
  };
}

/** Vite 8 (Rolldown) can bundle the npm `electron` shim into the output; that breaks packaged apps. */
const electronExternal = ['electron', /^electron\/.+/] as const;

/** Native addon: must load from unpacked `node_modules/node-pty` (see electron-builder asarUnpack), not from app.asar. */
const mainExternal = [...electronExternal, 'node-pty'] as const;

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: ['electron-store'] })],
    build: {
      rollupOptions: {
        external: [...mainExternal],
        input: {
          main: resolve(__dirname, 'src/main/main.ts'),
        },
        output: {
          format: 'cjs',
          // Must run before any Chromium init / native requires (bundler may reorder imports).
          banner: `const __ebLinuxElectron=require("electron");if(process.platform==="linux"&&__ebLinuxElectron.app.isPackaged){__ebLinuxElectron.app.commandLine.appendSwitch("no-sandbox");}`,
        },
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        external: [...electronExternal],
        input: {
          preload: resolve(__dirname, 'src/preload/preload.ts'),
        },
      },
    },
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    base: './',
    plugins: [react(), stripCrossoriginInBuiltHtml()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
        },
      },
    },
  },
});
