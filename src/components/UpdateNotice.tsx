/**
 * 新版本提示：GitHub Pages 重新部署后，Service Worker 会安装新的应用外壳。
 * 当前页面不会自己跳走（避免打断阅读），只在角落提示，由用户决定何时更新。
 *
 * 更新不是「刷新一下」：等待中的 worker 必须先 SKIP_WAITING 激活，
 * 否则刷新后仍是旧外壳。所以按钮先发消息，等 controllerchange 再刷新。
 */
import React, { useEffect, useRef, useState } from 'react';

const reloadPage = () => window.location.reload();

interface UpdateNoticeProps {
  /** 测试可注入；生产环境默认真正刷新页面。 */
  onReload?: () => void;
}

const UpdateNotice: React.FC<UpdateNoticeProps> = ({ onReload = reloadPage }) => {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  // 首次安装时 clients.claim() 也会触发 controllerchange：只有用户点了更新才刷新。
  const reloadPending = useRef(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let alive = true;
    let registration: ServiceWorkerRegistration | null = null;

    const showWaiting = () => {
      if (alive && registration?.waiting && navigator.serviceWorker.controller) {
        setWaiting(registration.waiting);
      }
    };
    const onUpdateFound = () => {
      const worker = registration?.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        // 已有 controller 才是「更新」；首次安装不该弹提示。
        if (worker.state === 'installed' && navigator.serviceWorker.controller) showWaiting();
      });
    };

    void navigator.serviceWorker.ready.then((next) => {
      if (!alive) return;
      registration = next;
      registration.addEventListener('updatefound', onUpdateFound);
      showWaiting();
      // 打开页面就查一次更新，不依赖浏览器自身的检查周期。
      void registration.update?.().catch(() => undefined);
    }).catch(() => undefined);

    // 新 worker 激活后只刷新一次，避免反复跳转。
    const onControllerChange = () => { if (reloadPending.current) onReload(); };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void registration?.update?.().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [onReload]);

  const applyUpdate = () => {
    if (!waiting) { onReload(); return; }
    reloadPending.current = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
  };

  if (!waiting || dismissed) return null;

  return (
    <output className="fixed bottom-20 left-1/2 z-50 block w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-lg border border-brand/30 bg-surface p-3 text-center text-sm text-navy shadow-raised md:bottom-6">
      <span>uRead 有新版本可用</span>
      <button type="button" onClick={applyUpdate}
        className="ml-3 rounded bg-brand px-3 py-1 text-white hover:bg-brandActive">
        立即更新
      </button>
      <button type="button" onClick={() => setDismissed(true)}
        className="ml-2 rounded px-2 py-1 text-navy underline hover:bg-mist">
        稍后
      </button>
    </output>
  );
};

export default UpdateNotice;
