/** 书稿 CTA 组件：真实书稿给出真实链接，非书稿笔记不占位。 */
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import OwnBookCta from '../../src/components/OwnBookCta';

afterEach(cleanup);

describe('OwnBookCta 组件', () => {
  it('书稿笔记给出真实落地页与阅读器链接', () => {
    render(<OwnBookCta slug="B5-科技科普__《知识库工程学》-朱宝" />);
    expect(screen.getByText('作者书稿 · THINK')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '主站书稿落地页 ↗' })).toHaveAttribute(
      'href',
      'https://zhubao315.github.io/books/knowledge-base-engineering/',
    );
    expect(screen.getByRole('link', { name: '在线阅读全书 ↗' })).toHaveAttribute(
      'href',
      'https://zhubao315.github.io/uRead/books/reader.html?id=38036cf7bf29',
    );
  });

  it('非书稿笔记不渲染任何占位块', () => {
    const { container } = render(<OwnBookCta slug="B1-文学虚构__《三体》-刘慈欣" />);
    expect(container).toBeEmptyDOMElement();
  });
});
