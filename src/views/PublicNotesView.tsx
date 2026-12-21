import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** 把命中的词包成 <mark>：输出 React 节点，绝不拼 HTML 字符串。 */
function highlight(text: string, words: string[]): React.ReactNode {
  if (!words.length) return text;
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(pattern).map((part, index) =>
    words.some((w) => w.toLowerCase() === part.toLowerCase())
      ? <mark key={index} className="rounded bg-yellow-200 px-0.5">{part}</mark>
      : part,
  );
}
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { TagsIcon, ListIcon, BookOpenIcon } from '../components/icons';
import { SITE_BASE } from '../config';
import { filterNotes, loadNoteIndexResult, loadSearchText, watchPublicNotes, type PublicNotesResult } from '../data/publicNotes';
import { noteHref } from '../data/noteRoutes';
import { archiveToCsv, archiveToJson, downloadBlob, exportDate } from '../data/exportArchive';
import { loadPublicNotes } from '../data/publicNotes';
import { useNoteCovers } from '../hooks/useNoteCovers';

/**
 * 公开笔记列表。只读：不写 IndexedDB、不新建任何 store，
 * 因此不影响本地数据的八类备份口径。
 */
const PublicNotesView: React.FC = () => {
  const navigate = useNavigate();
  const [result, setResult] = useState<PublicNotesResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const setQuery = (value: string) => setParams(value ? { q: value } : {}, { replace: true });
  const [category, setCategory] = useState('');
  const [shown, setShown] = useState(60);
  const [updated, setUpdated] = useState(false);
  const covers = useNoteCovers();
  // 全文搜索索引按需加载：用户真正输入关键词才开始下载，首屏不为搜索付流量。
  const [searchText, setSearchText] = useState<Record<string, string> | null>(null);
  const searchTextStarted = useRef(false);
  // 全量 JSON 导出两步走：第一次点击只亮警示，再点才下载 26MB——不弹 confirm，可访问性更好。
  const [confirmFullExport, setConfirmFullExport] = useState(false);
  const [exportingFull, setExportingFull] = useState(false);

  const exportCsv = () => {
    const rows = (result?.notes ?? []).map((note) => ({
      title: note.title,
      author: note.author,
      category: note.category,
      updated: note.updated,
      tags: note.tags,
      noteId: note.note_id ?? '',
      url: `https://zhubao315.github.io/uRead/read/${note.note_id || encodeURIComponent(note.slug)}`,
    }));
    downloadBlob(`uRead-reading-archive-${exportDate()}.csv`, archiveToCsv(rows), 'text/csv');
  };

  const exportFullJson = async () => {
    if (!confirmFullExport || exportingFull) return;
    setExportingFull(true);
    try {
      const snapshot = await loadPublicNotes();
      if (snapshot.available) {
        downloadBlob(`uRead-reading-archive-full-${exportDate()}.json`, archiveToJson(snapshot.notes), 'application/json');
      }
    } finally {
      setExportingFull(false);
      setConfirmFullExport(false);
    }
  };

  const refresh = async () => {
    setLoading(true);
    setResult(await loadNoteIndexResult());
    setLoading(false);
  };

  useEffect(() => {
    let alive = true;
    // 显式 no-op：首次清单加载成功前不触发清理，避免把"尚未开始监听"误判成"已停止监听"。
    let stop: () => void = () => undefined;
    void loadNoteIndexResult().then((next) => {
      if (!alive) return;
      setResult(next);
      setLoading(false);
      // 必须用首次成功加载到的真实版本启动监听；传空字符串会让第一次
      // 定时检查把「现存版本」误判成「有新内容」。
      stop = watchPublicNotes(next.manifest?.version ?? '', (updatedResult) => {
        if (alive) {
          setResult(updatedResult);
          setUpdated(true);
        }
      });
    });
    return () => {
      alive = false;
      stop();
    };
  }, []);

  // 全文索引传输实测 ~9MB（gzip）：等用户敲第一个字才开始下载，首搜必卡。
  // 改为搜索框聚焦即预取（强意图信号，不为不搜索的人烧流量），URL 带清单
  // 版本让重复访客命中浏览器缓存；索引到位前标题/标签/摘要搜索已可用。
  const startSearchTextLoad = useCallback(() => {
    if (searchText || searchTextStarted.current) return;
    searchTextStarted.current = true;
    void loadSearchText('low', result?.manifest?.version ?? '')
      .then((entries) => { setSearchText(entries); })
      .catch(() => { searchTextStarted.current = false; });
  }, [searchText, result?.manifest?.version]);

  // 首次带关键词进入（如分享链接 ?q=）也要触发；加载失败不标记完成，下次输入会重试。
  useEffect(() => {
    if (!query.trim()) return;
    startSearchTextLoad();
  }, [query, startSearchTextLoad]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of result?.notes ?? []) {
      const category = note.category?.trim();
      // 空分类的脏数据不占筛选 chip——否则渲染出一个裸「（1）」按钮，读者莫名其妙。
      // 这类笔记在「全部分类」下照常可见，只是不参与按类筛选。
      if (!category) continue;
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'zh-Hans-CN'));
  }, [result]);

  const visible = useMemo(() => {
    const filtered = filterNotes(result?.notes ?? [], query, searchText);
    return category ? filtered.filter((note) => note.category === category) : filtered;
  }, [result, query, category, searchText]);

  if (loading && result === null) {
    return <p className="font-inter text-gray-700">正在读取公开笔记…</p>;
  }
  if (!result?.available) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-6 font-inter">
        <h1 className="text-xl font-bold text-gray-900">公开笔记尚未生成</h1>
        <p className="mt-2 text-gray-700">{result?.error || '还没有可展示的笔记。'}</p>
        <p className="mt-2 text-sm text-gray-600">
          在本机运行 <code className="rounded bg-white px-1">node scripts/sync-notes.mjs</code>
          后重新打开本页。本地的读书笔记（IndexedDB）不受影响。
        </p>
        <button type="button" onClick={() => void refresh()} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
          重新读取
        </button>
      </section>
    );
  }

  const manifest = result.manifest;
  return (
    <section className="font-inter">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">公开读书笔记</h1>
        <p className="mt-1 text-sm text-gray-600">
          共 {manifest?.note_count ?? result.notes.length} 篇{(manifest?.audio_count ?? 0) > 0 ? ` · ${manifest?.audio_count} 篇可听` : ''} ·
          版本 {manifest?.version ?? '未知'} · 生成于 {(manifest?.generated_at ?? '未知').slice(0, 10)}
        </p>
        <p className="mt-1 text-sm text-gray-600">
          这些笔记从 Obsidian 仓库同步而来，内容由笔记作者负责；本站只读，不会修改原文。
        </p>
      </header>

      {updated ? (
        <output className="block mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-2 text-green-800">
          笔记有新版本，列表已更新。
          <button type="button" onClick={() => setUpdated(false)} className="ml-3 underline">知道了</button>
        </output>
      ) : null}

      <p className="mb-5 text-sm">
        <Link to="/themes" className="mr-4 text-violet-700 hover:underline"><TagsIcon size="sm" className="mr-1 inline" />主题阅读 →</Link>
        <Link to="/lists" className="mr-4 text-amber-700 hover:underline"><ListIcon size="sm" className="mr-1 inline" />书单推荐 →</Link>
        <a href={`${SITE_BASE}books/`} className="text-emerald-700 hover:underline"><BookOpenIcon size="sm" className="mr-1 inline" />书库 →</a>
      </p>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label htmlFor="public-note-search" className="sr-only">搜索公开笔记</label>
        <input
          id="public-note-search"
          type="search"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setShown(60); }}
          onFocus={startSearchTextLoad}
          placeholder="搜索标题、标签或全文"
          className="w-72 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
        />
        <button type="button" onClick={() => void refresh()} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm hover:bg-gray-50">
          立即刷新
        </button>
        {visible.length ? (
          <button type="button"
            onClick={() => {
              const picked = visible[Math.floor(Math.random() * visible.length)];
              navigate(noteHref(picked.slug, picked.note_id));
            }}
            className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 hover:bg-amber-100">
            随手翻一篇
          </button>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={exportCsv}
            title="导出当前列表为 CSV（书名/作者/分类/标签/永久地址），用已加载数据，不额外下载"
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
            导出 CSV
          </button>
          <button type="button" onClick={() => void exportFullJson()}
            disabled={exportingFull}
            title="下载全部笔记正文的完整备份（约 26MB），需要点两次确认"
            className={`rounded-lg border px-3 py-2 text-sm ${confirmFullExport ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
            {exportingFull ? '正在打包…' : confirmFullExport ? '确认下载全量 JSON（~26MB）' : '导出全量 JSON'}
          </button>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { setCategory(''); setShown(60); }}
          className={`rounded-full px-3 py-1 text-sm ${category === '' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
        >
          全部分类
        </button>
        {categories.map(([name, count]) => (
          <button
            key={name}
            type="button"
            onClick={() => { setCategory(name); setShown(60); }}
            className={`rounded-full px-3 py-1 text-sm ${category === name ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            {name}（{count}）
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="font-inter text-gray-700">没有匹配的笔记，换个关键词试试。</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.slice(0, shown).map((note) => (
            <li key={note.slug} className="flex gap-3 rounded-xl border border-gray-200 bg-white p-4 hover:border-blue-300">
              {covers[note.slug] ? (
                <img
                  src={covers[note.slug]}
                  alt=""
                  width={48}
                  height={72}
                  loading="lazy"
                  decoding="async"
                  className="h-[72px] w-12 shrink-0 rounded border border-gray-200 object-cover"
                />
              ) : null}
              <div className="min-w-0">
                <Link to={noteHref(note.slug, note.note_id)} className="font-inter text-lg font-semibold text-blue-700 hover:underline">
                  {highlight(note.title, query.trim().split(/\s+/).filter(Boolean))}
                </Link>
                <p className="mt-1 text-sm text-gray-600">
                  {note.author || '作者未标注'} · {note.category || '未分类'}
                  {note.audio ? ' · 可听' : ''}
                </p>
                {note.tags.length > 0 ? (
                  <p className="mt-2 text-xs text-gray-500">{note.tags.join(' / ')}</p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {shown < visible.length ? (
        <button type="button" onClick={() => setShown((value) => value + 60)}
          className="mt-5 w-full rounded-lg border border-blue-200 bg-blue-50 py-3 text-sm font-medium text-blue-700 hover:bg-blue-100">
          已显示 {Math.min(shown, visible.length)} / {visible.length} 篇，点此加载更多
        </button>
      ) : null}
      <p className="mt-6 text-xs text-gray-500">
        共匹配 {visible.length} 篇，当前显示 {Math.min(shown, visible.length)} 篇（每 30 秒自动检查新版本）。
        {query.trim() && !searchText ? ' 全文索引加载中，标题/标签搜索已可用…' : ''}
      </p>
    </section>
  );
};

export default PublicNotesView;
