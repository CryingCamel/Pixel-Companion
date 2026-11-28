#!/usr/bin/env node
/**
 * 把 vendor 像素引擎、DSH 运行时、样式表与默认配置拼装成单个客户端插件产物 client.js。
 *
 * 产物形态遵循 DSH 客户端插件契约：
 *   window.__ModuleLoader__.load({ id: '<包名>', factory(require) { ... return { apply(ctx) } } })
 * 工厂函数本身保持零副作用；像素引擎与运行时只在 apply 阶段（DOM 就绪后）求值。
 *
 * 用法：
 *   node tools/build-client.mjs            # 生成 client.js
 *   node tools/build-client.mjs --check    # 只做语法与体积校验
 */
import { readFile, writeFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const rootDir = join(here, '..')

const read = (rel) => readFile(join(rootDir, rel), 'utf8')

const pkg = JSON.parse(await read('package.json'))
const rigSource = await read('vendor/dual-mascot-rig.js')
const runtimeSource = await read('runtime/companion-runtime.dsh.js')
const cssText = await read('runtime/companion.css')
const defaultConfig = JSON.parse(await read('config.default.json'))

for (const [name, source] of [['vendor/dual-mascot-rig.js', rigSource], ['runtime/companion-runtime.dsh.js', runtimeSource]]) {
  if (source.includes('</script')) throw new Error(`${name} 含 </script，无法安全内联`)
}

const banner = `/*!
 * Pixel Companion for DeepSeek Harness — 客户端产物，由 tools/build-client.mjs 生成，请勿手改。
 * 角色形象与像素物理引擎来自 Codex Pixel Companion / Obsidian Prism 生态的 dual-mascot-rig.js。
 * License: GPL-3.0-only
 */`

const clientSource = `${banner}
window.__ModuleLoader__.load({
  id: ${JSON.stringify(pkg.name)},
  factory(require) {
    'use strict';

    /** DSH 客户端插件运行时版本，与 package.json 保持同步 */
    const VERSION = ${JSON.stringify(pkg.version)};
    /** 单条 JSON 记录的配置键；写入是原子的，跨窗口由 storage 事件同步 */
    const STORAGE_KEY = 'pixel-companion:config:v1';
    /** 运行时样式表（与宿主主题无关，全部收在 .ag-pc-* 命名空间内） */
    const CSS_TEXT = ${JSON.stringify(cssText)};
    /** 出厂默认配置：与 config.default.json 完全一致 */
    const DEFAULT_CONFIG = ${JSON.stringify(defaultConfig, null, 2)};

    function readStoredConfig() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (err) {
        console.warn('[pixel-companion] 读取已保存配置失败，回落到默认配置', err);
        return null;
      }
    }

    function writeStoredConfig(config) {
      try {
        // 单次 setItem 写入完整 JSON 记录：渲染进程内是原子替换，不会留下半截配置
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      } catch (err) {
        console.warn('[pixel-companion] 保存配置失败', err);
      }
    }

    /**
     * 求值像素引擎与运行时并挂载。只在 apply 阶段调用，保证工厂函数无副作用。
     * @returns 运行时的控制 API，失败时为 null
     */
    function createCompanion() {
      // ── vendor/dual-mascot-rig.js（原样内联，UMD 会挂到 window.__agDualMascotRig） ──
${rigSource}
      // ── runtime/companion-runtime.dsh.js（原样内联，注册 window.__agPixelCompanionBoot） ──
${runtimeSource}
      const boot = window.__agPixelCompanionBoot;
      if (typeof boot !== 'function') {
        console.warn('[pixel-companion] 运行时未注册启动入口');
        return null;
      }
      const result = boot({
        rigMod: window.__agDualMascotRig,
        cssText: CSS_TEXT,
        initialConfig: readStoredConfig() || DEFAULT_CONFIG,
        version: VERSION,
        onSaveConfig: writeStoredConfig,
      });
      if (!result || result.ok !== true) {
        console.warn('[pixel-companion] 挂载未完成', result);
        return null;
      }
      return window.__agPixelCompanionRuntime || null;
    }

    /**
     * 注册一个随插件卸载执行清理的副作用；宿主 context 没有 effect 时退化为页面卸载时清理。
     */
    function useEffect(ctx, run) {
      if (ctx && typeof ctx.effect === 'function') return ctx.effect(run);
      const cleanup = run();
      window.addEventListener('pagehide', () => {
        try { cleanup?.(); } catch (err) { console.warn('[pixel-companion] 清理失败', err); }
      }, { once: true });
      return cleanup;
    }

    return {
      inject: [],
      apply(ctx) {
        // 1) 等 composer 出现后挂载；卸载时销毁舞台、监听器与注入样式
        useEffect(ctx, () => {
          let api = null;
          let timer = 0;
          let disposed = false;

          const start = () => {
            if (disposed || api) return;
            if (!document.querySelector('[data-composer-card]')) {
              timer = window.setTimeout(start, 400);
              return;
            }
            api = createCompanion();
          };

          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', start, { once: true });
          } else {
            start();
          }

          return () => {
            disposed = true;
            window.clearTimeout(timer);
            document.removeEventListener('DOMContentLoaded', start);
            try { api?.destroy?.(); } catch (err) { console.warn('[pixel-companion] 卸载失败', err); }
            api = null;
          };
        });

        // 2) 多窗口实时同步：其他窗口写入配置时把新配置推给正在运行的实例
        useEffect(ctx, () => {
          const onStorage = (event) => {
            if (event.key !== STORAGE_KEY || !event.newValue) return;
            try {
              window.__agPixelCompanionRuntime?.applyExternalConfig?.(JSON.parse(event.newValue));
            } catch (err) {
              console.warn('[pixel-companion] 同步其他窗口的配置失败', err);
            }
          };
          window.addEventListener('storage', onStorage);
          return () => window.removeEventListener('storage', onStorage);
        });
      },
    };
  },
});
`

const outPath = join(rootDir, 'client.js')
const checkOnly = process.argv.includes('--check')

if (checkOnly) {
  console.log(`client.js 体积：${Buffer.byteLength(clientSource, 'utf8')} 字节`)
} else {
  await writeFile(outPath, clientSource, 'utf8')
  const info = await stat(outPath)
  console.log(`已生成 ${outPath}（${info.size} 字节）`)
}
