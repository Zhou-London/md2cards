import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compile } from '@tailwindcss/node';

const HEROUI_ENTRY_CSS = `@import "tailwindcss";\n@import "@heroui/styles";\n`;

// Utility candidates used by template / pagination markup in addition to @heroui/styles BEM rules
const UTILITY_CANDIDATES = [
  'flex',
  'inline-flex',
  'grid',
  'hidden',
  'items-center',
  'items-start',
  'justify-between',
  'justify-center',
  'gap-1',
  'gap-1.5',
  'gap-2',
  'gap-3',
  'w-full',
  'h-full',
  'min-w-0',
  'min-h-0',
  'shrink-0',
  'grow',
  'truncate',
  'tabular-nums',
  'font-medium',
  'font-semibold',
  'text-xs',
  'text-sm',
];

let memoryCachedUrl = null;

/**
 * Compile `@tailwindcss/node` + `@heroui/styles` once and cache the resulting CSS bundle
 * under `node_modules/.cache/md2cards/` so subsequent CLI runs take < 1ms and work 100% offline.
 */
export async function ensureHeroUiStylesheet(packageRoot) {
  if (memoryCachedUrl) return memoryCachedUrl;

  let heroUiVersion = '3';
  try {
    const pkgJsonPath = path.join(
      packageRoot,
      'node_modules',
      '@heroui',
      'styles',
      'package.json'
    );
    if (existsSync(pkgJsonPath)) {
      heroUiVersion = JSON.parse(readFileSync(pkgJsonPath, 'utf8')).version || '3';
    }
  } catch {
    // fallback version key
  }

  const hash = crypto
    .createHash('sha1')
    .update(`heroui:${heroUiVersion}|css:${HEROUI_ENTRY_CSS}|cand:${UTILITY_CANDIDATES.join(',')}`)
    .digest('hex')
    .slice(0, 12);

  const cacheDir = path.join(packageRoot, 'node_modules', '.cache', 'md2cards');
  const cssFilePath = path.join(cacheDir, `heroui-v${heroUiVersion}-${hash}.css`);

  if (!existsSync(cssFilePath)) {
    await fs.mkdir(cacheDir, { recursive: true });
    const compiler = await compile(HEROUI_ENTRY_CSS, {
      base: packageRoot,
      onDependency: () => {},
    });
    const compiledCss = compiler.build(UTILITY_CANDIDATES);
    await fs.writeFile(cssFilePath, compiledCss, 'utf8');
  }

  memoryCachedUrl = pathToFileURL(cssFilePath).href;
  return memoryCachedUrl;
}
