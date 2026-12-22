/**
 * 应用级提示：新版本更新流程与离线/恢复提示。
 *
 * 更新流程的关键不是「刷新」，而是先让等待中的 worker 激活（SKIP_WAITING），
 * 等 controllerchange 再刷新；首次安装不该弹提示。
 */
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import OfflineNotice from '../../src/components/OfflineNotice';
import UpdateNotice from '../../src/components/UpdateNotice';

interface WorkerMock {
  state: string;
  postMessage: ReturnType<typeof vi.fn>;
  addEventListener: (type: string, fn: () => void) => void;
  emit: (type: string) => void;
}

const makeWorker = (): WorkerMock => {
  const listeners: Record<string, () => void> = {};
  return {
    state: 'installing',
    postMessage: vi.fn(),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    emit: (type) => listeners[type]?.(),
  };
};

interface RegistrationMock {
  waiting: WorkerMock | null;
  installing: WorkerMock | null;
  update: ReturnType<typeof vi.fn>;
  addEventListener: (type: string, fn: () => void) => void;
  emit: (type: string) => void;
}

const makeRegistration = (): RegistrationMock => {
  const listeners: Record<string, () => void> = {};
  return {
    waiting: null,
    installing: null,
    update: vi.fn(async () => undefined),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    emit: (type) => listeners[type]?.(),
  };
};

const defineServiceWorker = (registration: RegistrationMock, controller: object | null) => {
  const listeners: Record<string, () => void> = {};
  const serviceWorker = {
    ready: Promise.resolve(registration),
    controller,
    addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; },
    removeEventListener: vi.fn(),
    emit: (type: string) => listeners[type]?.(),
  };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
  return serviceWorker;
};

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  vi.useRealTimers();
});

describe('UpdateNotice 更新流程', () => {
  it('首次安装不提示（没有 controller），打开页面会主动查一次更新', async () => {
    const registration = makeRegistration();
    defineServiceWorker(registration, null);
    render(<UpdateNotice />);
    await waitFor(() => expect(registration.update).toHaveBeenCalled());
    expect(screen.queryByText('uRead 有新版本可用')).not.toBeInTheDocument();
  });

  it('已有等待中的 worker：提示 → 发 SKIP_WAITING → controllerchange 后刷新一次', async () => {
    const registration = makeRegistration();
    const worker = makeWorker();
    registration.waiting = worker;
    const serviceWorker = defineServiceWorker(registration, {});
    const onReload = vi.fn();
    render(<UpdateNotice onReload={onReload} />);

    expect(await screen.findByText('uRead 有新版本可用')).toBeInTheDocument();
    // 首次安装的 clients.claim() 也会发 controllerchange：没点更新前不许刷新。
    act(() => serviceWorker.emit('controllerchange'));
    expect(onReload).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '立即更新' }));
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(onReload).not.toHaveBeenCalled();

    act(() => serviceWorker.emit('controllerchange'));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('updatefound → installing 完成安装后才提示', async () => {
    const registration = makeRegistration();
    const worker = makeWorker();
    defineServiceWorker(registration, {});
    render(<UpdateNotice />);
    await waitFor(() => expect(registration.update).toHaveBeenCalled());

    act(() => {
      registration.installing = worker;
      registration.emit('updatefound');
    });
    expect(screen.queryByText('uRead 有新版本可用')).not.toBeInTheDocument();

    act(() => {
      registration.waiting = worker;
      worker.state = 'installed';
      worker.emit('statechange');
    });
    expect(await screen.findByText('uRead 有新版本可用')).toBeInTheDocument();
  });

  it('「稍后」收起提示，不打断当前阅读', async () => {
    const registration = makeRegistration();
    registration.waiting = makeWorker();
    defineServiceWorker(registration, {});
    render(<UpdateNotice />);
    await screen.findByText('uRead 有新版本可用');
    fireEvent.click(screen.getByRole('button', { name: '稍后' }));
    expect(screen.queryByText('uRead 有新版本可用')).not.toBeInTheDocument();
  });
});

describe('OfflineNotice 离线提示', () => {
  it('在线时不渲染；断网提示可打开的页面；恢复后确认并自动消失', () => {
    vi.useFakeTimers();
    const { container } = render(<OfflineNotice />);
    expect(container).toBeEmptyDOMElement();

    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByText('当前离线 · 已缓存的页面仍可打开')).toBeInTheDocument();

    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.getByText('已恢复联网')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(4100); });
    expect(screen.queryByText('已恢复联网')).not.toBeInTheDocument();
  });

  it('打开时就已经离线：直接给出说明', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    render(<OfflineNotice />);
    expect(screen.getByText('当前离线 · 已缓存的页面仍可打开')).toBeInTheDocument();
  });
});
