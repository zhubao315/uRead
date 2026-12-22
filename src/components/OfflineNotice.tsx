/**
 * 离线/恢复提示。
 *
 * 离线时说明「已缓存的页面仍可打开」（与离线外壳的真实能力一致），
 * 恢复联网后确认一句再自动消失——不让读者以为页面坏了。
 */
import React, { useEffect, useState } from 'react';

const BACK_ONLINE_MS = 4000;

const OfflineNotice: React.FC = () => {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [justBack, setJustBack] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    const onOffline = () => { setJustBack(false); setOffline(true); };
    const onOnline = () => {
      setOffline(false);
      setJustBack(true);
      timer = window.setTimeout(() => setJustBack(false), BACK_ONLINE_MS);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (!offline && !justBack) return null;

  return (
    <output
      aria-live="polite"
      className={`fixed left-1/2 top-20 z-50 block w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-lg border p-2 text-center text-xs shadow-raised ${
        offline
          ? 'border-amber-200 bg-amber-50 text-amber-800'
          : 'border-green-200 bg-green-50 text-green-700'
      }`}
    >
      {offline ? '当前离线 · 已缓存的页面仍可打开' : '已恢复联网'}
    </output>
  );
};

export default OfflineNotice;
