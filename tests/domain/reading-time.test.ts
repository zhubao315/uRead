import { describe, expect, it } from 'vitest';

import { estReadingMinutes } from '../../src/domain/reading-time';

describe('阅读时长估算', () => {
  it('短笔记至少 1 分钟，不显示 0 分钟误导', () => {
    expect(estReadingMinutes('一句话。')).toBe(1);
    expect(estReadingMinutes('')).toBe(1);
  });

  it('中文按字折算：4000 字约 10 分钟', () => {
    expect(estReadingMinutes('字'.repeat(4000))).toBe(10);
  });

  it('西文按词折算：2000 个英文词约 2.5 → 3 分钟', () => {
    expect(estReadingMinutes('word '.repeat(2000))).toBe(3);
  });

  it('代码块不计入时长', () => {
    const code = 'x'.repeat(8000);
    const body = `前言。\n\n\`\`\`js\n${code}\n\`\`\`\n`;
    expect(estReadingMinutes(body)).toBe(1);
  });

  it('中英混合叠加', () => {
    const body = '字'.repeat(400) + ' ' + 'word '.repeat(400);
    // 400 字位 + 200 词位 = 600 → 2 分钟
    expect(estReadingMinutes(body)).toBe(2);
  });
});
