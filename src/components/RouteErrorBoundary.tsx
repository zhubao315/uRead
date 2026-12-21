import React from 'react';

interface RouteErrorBoundaryProps {
  children: React.ReactNode;
}

interface RouteErrorBoundaryState {
  error: Error | null;
}

/**
 * 路由级兜底：懒加载 chunk 拉不下来（离线且没访问过、或发版后旧资源失效）
 * 时，React 默认会把整棵树卸载成白屏。这里给出可理解的状态与重试入口，
 * 不伪造内容、不吞掉错误。
 */
class RouteErrorBoundary extends React.Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-6 font-inter">
        <h1 className="text-xl font-bold text-gray-900">
          {offline ? '当前离线，这个页面还没缓存' : '这个页面加载失败了'}
        </h1>
        <p className="mt-2 text-sm text-gray-700">
          {offline
            ? '你访问过的页面仍可打开；联网后再试这个地址即可。'
            : '可能是新版本发布后旧的资源已失效，重新加载通常能恢复。'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 rounded border border-amber-300 bg-white px-3 py-1.5 text-sm text-amber-800 hover:bg-amber-100"
        >
          重新加载
        </button>
      </section>
    );
  }
}

export default RouteErrorBoundary;
