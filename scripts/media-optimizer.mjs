#!/usr/bin/env node
/**
 * 媒体资产优化：把 public/media 下的图片限到显示需要的尺寸并重压。
 *
 * 为什么：封面在界面上最大只有 ~200px，却存着 1400×1800 的原图
 * （1835 张 JPG / 203 MiB）。这里保持文件名与扩展名不变（多份 manifest
 * 按路径引用，永久地址纪律优先于格式转换），只做「限长边 + 去元数据 + 重压」，
 * 因此所有引用零改动；重复运行是幂等的（长边达标即不再编码）。
 *
 * 依赖 ImageMagick（magick / convert），只在真正改写时调用。
 * 用法：node scripts/media-optimizer.mjs [--write] [--check]
 *   默认 dry-run 报告；--write 实际改写；--check 超预算退出码 1。
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEDIA = path.join(ROOT, 'public', 'media');

/** 长边上限与重压质量；字节预算由产物实测后收紧。 */
export const MEDIA_BUDGET = {
  maxLongSide: 800,
  jpegQuality: 82,
  webpQuality: 80,
  totalBytes: 110 * 1024 * 1024,
  maxFileBytes: 260 * 1024,
};

/**
 * 单张图的处置计划：只有超过长边上限才缩放（幂等）；
 * 尺寸达标但字节偏大的图不反复重压，交给预算报告暴露。
 * @param {{width: number, height: number}} image
 * @returns {{action: 'keep'} | {action: 'resize', targetLongSide: number}}
 */
export function planImage({ width, height }, budget = MEDIA_BUDGET) {
  const longSide = Math.max(Number(width) || 0, Number(height) || 0);
  if (!longSide) return { action: 'keep' };
  return longSide > budget.maxLongSide
    ? { action: 'resize', targetLongSide: budget.maxLongSide }
    : { action: 'keep' };
}

/**
 * 体积预算核对：返回违规描述（空数组 = 通过）。
 * @param {Array<{path: string, bytes: number}>} files
 */
export function mediaBudgetViolations(files, budget = MEDIA_BUDGET) {
  const violations = [];
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  if (total > budget.totalBytes) {
    violations.push(`媒体总体积 ${(total / 1048576).toFixed(1)} MiB 超过预算 ${(budget.totalBytes / 1048576).toFixed(1)} MiB（运行 npm run media:optimize）`);
  }
  for (const file of files) {
    if (file.bytes > budget.maxFileBytes) {
      violations.push(`${file.path} ${(file.bytes / 1024).toFixed(0)} KiB 超过单文件预算 ${(budget.maxFileBytes / 1024).toFixed(0)} KiB`);
    }
  }
  return violations;
}

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export function listMediaFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listMediaFiles(full));
    else if (IMAGE_EXT.test(entry.name)) out.push(full);
  }
  return out.sort();
}

const dimensionsOf = (files) => {
  const output = execFileSync('magick', ['identify', '-format', '%w %h %m %i\n', ...files], { maxBuffer: 64 * 1024 * 1024 }).toString();
  const map = new Map();
  for (const line of output.trim().split('\n')) {
    const match = /^(\d+) (\d+) (\w+) (.+)$/.exec(line);
    if (match) map.set(match[4], { width: Number(match[1]), height: Number(match[2]), format: match[3].toLowerCase() });
  }
  return map;
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const write = process.argv.includes('--write');
  const check = process.argv.includes('--check');
  const files = listMediaFiles(MEDIA);

  if (check) {
    const violations = mediaBudgetViolations(files.map((file) => ({ path: path.relative(ROOT, file), bytes: statSync(file).size })));
    if (violations.length) {
      console.error(violations.join('\n'));
      process.exit(1);
    }
    const total = files.reduce((sum, file) => sum + statSync(file).size, 0);
    console.log(`媒体体积预算通过：${(total / 1048576).toFixed(1)} MiB / ${files.length} 个文件。`);
  } else {
    const dims = dimensionsOf(files);
    const planned = files
      .map((file) => ({ file, plan: planImage(dims.get(file) ?? { width: 0, height: 0 }) }))
      .filter((item) => item.plan.action === 'resize');
    let saved = 0;
    let done = 0;
    for (const { file } of planned) {
      const format = dims.get(file).format;
      const temp = `${file}.tmp${path.extname(file)}`;
      const quality = format === 'webp' ? String(MEDIA_BUDGET.webpQuality) : String(MEDIA_BUDGET.jpegQuality);
      if (!write) { done += 1; continue; }
      try {
        execFileSync('magick', [file, '-resize', `${MEDIA_BUDGET.maxLongSide}x${MEDIA_BUDGET.maxLongSide}>`, '-strip', '-quality', quality, temp]);
        const before = statSync(file).size;
        const after = statSync(temp).size;
        if (after < before) { renameSync(temp, file); saved += before - after; done += 1; }
        else { rmSync(temp); }
      } catch (error) {
        rmSync(temp, { force: true });
        console.error(`跳过 ${path.relative(ROOT, file)}：${error.message.split('\n')[0]}`);
      }
    }
    const total = files.reduce((sum, file) => sum + statSync(file).size, 0);
    console.log(write
      ? `已优化 ${done}/${planned.length} 张，节省 ${(saved / 1048576).toFixed(1)} MiB；当前媒体总体积 ${(total / 1048576).toFixed(1)} MiB。`
      : `待优化 ${planned.length}/${files.length} 张（长边 > ${MEDIA_BUDGET.maxLongSide}）；当前媒体总体积 ${(total / 1048576).toFixed(1)} MiB。加 --write 执行。`);
  }
}
