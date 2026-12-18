import React from 'react';
import { Link } from 'react-router-dom';

import { SITE_BASE, SUPPORT_LABEL, SUPPORT_URL } from '../config';

/**
 * 全站页脚：订阅（RSS）与支持的固定入口。
 *
 * 变现三件套里这是「沉淀」和「转化」的公共底座：
 *   - RSS 订阅把一次性读者变成长期读者；
 *   - 支持入口（配置了账号才显示）承接打赏/赞助；
 *   - 书稿入口把阅读流量导向自己的知识产品。
 * 只放真实存在的东西：SUPPORT_URL 为空就整块不渲染，不放编造链接。
 */
const SiteFooter: React.FC = () => (
  // pb 加大：移动端底部有固定导航条，页脚不能贴在它下面。
  <footer className="mx-auto mt-16 max-w-5xl border-t border-border px-4 pb-24 pt-8 text-sm text-muted md:pb-8">
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <a
        href={`${SITE_BASE}rss.xml`}
        className="hover:text-brand hover:underline"
        title="订阅最新读书笔记（RSS）"
      >
        RSS 订阅
      </a>
      <Link to="/booklists" className="hover:text-brand hover:underline">全部书单</Link>
      <Link to="/read" className="hover:text-brand hover:underline">全部笔记</Link>
      {SUPPORT_URL ? (
        <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className="hover:text-brand hover:underline">
          {SUPPORT_LABEL} ↗
        </a>
      ) : null}
      <span className="ml-auto text-xs">
        © {new Date().getFullYear()} uRead · 内容出自个人阅读档案，欢迎署名转载
      </span>
    </div>
  </footer>
);

export default SiteFooter;
