/** 路由级错误边界：懒加载失败不能白屏。 */
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import RouteErrorBoundary from '../../src/components/RouteErrorBoundary';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
});

const Boom = () => {
  throw new Error('Failed to fetch dynamically imported module');
};

const renderBoom = () => {
  // React 会把被边界捕获的错误打到 console.error：测试里静音，断言看界面。
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<RouteErrorBoundary><Boom /></RouteErrorBoundary>);
};

describe('路由错误边界', () => {
  it('懒加载失败时显示可见的错误状态与重试入口，而不是白屏', () => {
    renderBoom();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('这个页面加载失败了');
    expect(screen.getByRole('button', { name: '重新加载' })).toBeInTheDocument();
  });

  it('离线时明确说「没缓存」，不甩笼统的失败', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    renderBoom();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('当前离线，这个页面还没缓存');
  });
});
