import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SITE_BASE } from '../config';
import { useColorScheme } from '../hooks/useColorScheme';
import { HomeIcon, BookOpenIcon, NotebookPenIcon, ListIcon, BriefcaseIcon, SearchIcon } from './icons';

const NavbarSearch: React.FC<{ initialQuery: string }> = ({ initialQuery }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [value, setValue] = useState(initialQuery);

  // 公开门户搜公开内容；工作台搜本机 IndexedDB。别用一个入口假装搜两套数据。
  const isWorkspace = location.pathname.startsWith('/workspace');
  const target = isWorkspace ? '/workspace/search' : '/find';
  const searchLabel = isWorkspace ? '搜索我的本地数据' : '搜索公开内容';
  const placeholder = isWorkspace ? '搜索我的数据' : '搜索公开内容';

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = value.trim();
        navigate(trimmed ? `${target}?q=${encodeURIComponent(trimmed)}` : target);
      }}
      className="flex items-center gap-2"
    >
      <label htmlFor="global-search" className="sr-only">
        {searchLabel}
      </label>
      <input
        id="global-search"
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        aria-label={searchLabel}
        className="w-36 lg:w-56 px-3 py-2 border border-gray-200 rounded-lg text-sm font-inter bg-white"
      />
      <button
        type="submit"
        aria-label="提交搜索"
        className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-all duration-150"
      >
<SearchIcon size="md" />
      </button>
    </form>
  );
};

const Navbar: React.FC = () => {
  const location = useLocation();
  const { dark, toggle: toggleTheme } = useColorScheme();
  const [menuOpen, setMenuOpen] = useState(false);

  // 菜单打开时按 Esc 关闭：键盘用户不必先把焦点移回按钮。
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const navItems: Array<{
    path: string;
    label: string;
    icon: React.ReactNode;
    /** Pages 上的静态目录不是 React 路由：必须用普通 <a>，否则会被 SPA 接管成 404。 */
    staticHref?: string;
  }> = [
    { path: '/', label: '首页', icon: <HomeIcon size="md" /> },
    { path: '/read', label: '笔记', icon: <NotebookPenIcon size="md" /> },
    { path: '/booklists', label: '书单', icon: <ListIcon size="md" /> },
    { path: '/books', label: '书籍', icon: <BookOpenIcon size="md" />, staticHref: `${SITE_BASE}books/` },
    { path: '/workspace', label: '工作台', icon: <BriefcaseIcon size="md" /> }
  ];

  return (
    <nav aria-label="主导航" className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          {/* Logo：统一品牌资产，不再用渐变方块 */}
          <Link to="/" className="flex items-center space-x-3 group cursor-pointer-custom">
            <img src={`${SITE_BASE}brand/logo-symbol.svg`} alt="" className="w-9 h-9 shrink-0" />
            <div>
              <span className="text-xl font-semibold tracking-tight text-navy">uRead</span>
              {/* 移动端隐藏副标语：logo 下方 + 品牌栏 + 首页 hero 会连排三次同一句话 */}
              <p className="hidden md:block text-xs font-medium tracking-[0.12em] text-muted -mt-0.5">READ · REFLECT · REVISIT</p>
            </div>
          </Link>

          {/* Navigation Items */}
          <div className="hidden md:flex space-x-1">
            {navItems.map((item) => {
              const active = location.pathname === item.path;
              const className = `relative flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-inter font-medium transition-all duration-200 cursor-pointer-custom ${
                active
                  ? 'text-blue-600 bg-blue-50'
                  : 'text-gray-700 hover:text-blue-600 hover:bg-gray-50'
              }`;
              const content = (
                <>
                  <span className={`transition-transform ${active ? 'scale-110' : ''}`}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                  {active && (
                    <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 w-1 h-1 bg-blue-600 rounded-full"></div>
                  )}
                </>
              );
              return item.staticHref ? (
                <a key={item.path} href={item.staticHref} aria-current={active ? 'page' : undefined} className={className}>{content}</a>
              ) : (
                <Link key={item.path} to={item.path} aria-current={active ? 'page' : undefined} className={className}>{content}</Link>
              );
            })}
          </div>

          {/* 搜索：以前只是一个没有 onClick 的图标按钮，点了不会有任何反应 */}
          {/*
            key 绑定 pathname：换页时重挂载输入框，让它带上目标页面的 ?q=，
            既不会出现「留着上次的关键词」，也不用在 effect 里 setState 造成级联渲染。
          */}
          <button type="button" onClick={toggleTheme} aria-label={dark ? '切换到日间模式' : '切换到夜间模式'}
            title={dark ? '切换到日间模式' : '切换到夜间模式'}
            className="hidden md:inline-flex rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:border-slate-600">
            {dark ? '☀' : '☾'}
          </button>
          <NavbarSearch
            key={location.pathname}
            initialQuery={new URLSearchParams(location.search).get('q') ?? ''}
          />
        </div>
      </div>

      {/* 移动端只保留品牌栏 + 菜单，内容导航交给底部 MobileBottomNav */}
      <div className="md:hidden border-t border-border bg-surface">
        <div className="container mx-auto flex items-center justify-between px-4 py-2">
          {/* 首页 hero 就在下一屏，同句标语不连排两次；其余页面这里是唯一品牌标语，保留 */}
          {location.pathname !== '/' && (
            <span className="text-xs tracking-[0.16em] text-muted">READ · REFLECT · REVISIT</span>
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggleTheme} aria-label={dark ? '切换到日间模式' : '切换到夜间模式'}
              className="min-h-[44px] min-w-[44px] rounded border border-border px-3 text-sm">
              {dark ? '☀' : '☾'}
            </button>
            <button type="button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen}
              aria-controls="uread-navbar-mobile-menu"
              aria-label={menuOpen ? '关闭导航菜单' : '打开导航菜单'}
              className="min-h-[44px] min-w-[44px] rounded border border-border px-3 text-sm">
              菜单
            </button>
          </div>
        </div>
        {menuOpen ? (
          <ul id="uread-navbar-mobile-menu" className="border-t border-border px-4 py-2">
            {navItems.map((item) => (
              <li key={item.path}>
                {item.staticHref ? (
                  <a href={item.staticHref} className="block py-2 text-sm text-navy" onClick={() => setMenuOpen(false)}>{item.label}</a>
                ) : (
                  <Link to={item.path} className="block py-2 text-sm text-navy" onClick={() => setMenuOpen(false)}>{item.label}</Link>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </nav>
  );
};

export default Navbar;