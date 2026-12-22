/* global document, localStorage */
/**
 * uRead 静态书库 — 书内搜索与高亮标记的界面。
 *
 * 纯规则在 reader-notes.js；这里只做 DOM 与 foliate-view 的交互：
 * 选区 → CFI → localStorage → 重绘批注；搜索走 view.search 并在面板里展示。
 */
import {
  addHighlight, excerptParts, highlightKey, normalizeSearchResults,
  parseHighlights, removeHighlight, SEARCH_RESULT_LIMIT, serializeHighlights,
} from './reader-notes.js';

const $ = (id) => document.getElementById(id);

export function setupReaderNotes({ view, book, Overlayer, showNotice, collapsePlayer }) {
  const storageKey = highlightKey(book.id);
  const readStorage = () => { try { return localStorage.getItem(storageKey) || '[]'; } catch { return '[]'; } };
  const saveStorage = () => {
    try { localStorage.setItem(storageKey, serializeHighlights(highlights)); } catch { /* 隐私模式：本次会话仍可用 */ }
  };

  let highlights = parseHighlights(readStorage());
  let results = [];
  let query = '';
  let panelOpen = false;

  /* ---------- 面板 ---------- */
  const setPanel = (open, focus) => {
    const panel = $('reader-panel');
    if (!panel) return;
    panelOpen = open;
    panel.classList.toggle('expanded', open);
    panel.setAttribute('aria-expanded', String(open));
    $('btn-search')?.setAttribute('aria-expanded', String(open));
    $('btn-marks')?.setAttribute('aria-expanded', String(open));
    if (open) {
      collapsePlayer?.();
      if (focus === 'search') $('search-input')?.focus();
      else $('marks-title')?.scrollIntoView?.({ block: 'nearest' });
    } else {
      view.clearSearch();
    }
  };

  /* ---------- 选区 → 标记 ---------- */
  const currentSelection = () => {
    for (const { doc, index } of view.renderer.getContents()) {
      const selection = doc?.getSelection?.();
      if (selection && !selection.isCollapsed && selection.rangeCount) {
        return { range: selection.getRangeAt(0), text: selection.toString(), index };
      }
    }
    return null;
  };

  const syncMarkButton = () => {
    const mark = $('btn-mark');
    if (mark) mark.disabled = !currentSelection();
  };

  const bindSelection = () => {
    for (const { doc } of view.renderer.getContents()) {
      if (!doc || doc.__ureadNotesBound) continue;
      doc.__ureadNotesBound = true;
      doc.addEventListener('selectionchange', syncMarkButton);
      doc.addEventListener('mouseup', syncMarkButton);
      doc.addEventListener('keyup', syncMarkButton);
    }
  };

  $('btn-mark')?.addEventListener('click', () => {
    const selection = currentSelection();
    if (!selection) return;
    const cfi = view.getCFI(selection.index, selection.range);
    if (!/^epubcfi\(/.test(String(cfi))) return;
    highlights = addHighlight(highlights, { cfi, text: selection.text });
    saveStorage();
    renderMarks();
    void view.addAnnotation({ value: cfi });
    syncMarkButton();
    showNotice?.('已标记选中文字');
  });

  // foliate 在每页渲染后重放批注：由我们决定画成什么样子。
  view.addEventListener('draw-annotation', (event) => {
    const { draw } = event.detail;
    draw(Overlayer.highlight, { color: 'rgba(250, 204, 21, .38)' });
  });

  // 点已标记的文字 → 打开标记夹。
  view.addEventListener('show-annotation', () => setPanel(true, 'marks'));

  const reapply = () => { for (const item of highlights) void view.addAnnotation({ value: item.cfi }); };

  const renderMarks = () => {
    const count = $('marks-count');
    if (count) count.textContent = String(highlights.length);
    const list = $('marks-list');
    if (!list) return;
    if (!highlights.length) {
      const empty = document.createElement('li');
      empty.className = 'marks-empty';
      empty.textContent = '还没有标记。选中正文后点工具栏的「标记」。';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(...highlights.map((item) => {
      const row = document.createElement('li');
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.className = 'marks-jump';
      jump.textContent = item.text || '（无摘录）';
      jump.title = item.text;
      jump.addEventListener('click', () => { void view.showAnnotation({ value: item.cfi }); });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'marks-delete';
      remove.textContent = '删除';
      remove.setAttribute('aria-label', `删除标记：${(item.text || item.cfi).slice(0, 30)}`);
      remove.addEventListener('click', () => {
        void view.deleteAnnotation({ value: item.cfi });
        highlights = removeHighlight(highlights, item.cfi);
        saveStorage();
        renderMarks();
      });
      row.append(jump, remove);
      return row;
    }));
  };

  /* ---------- 书内搜索 ---------- */
  const setStatus = (text) => { const el = $('search-status'); if (el) el.textContent = text; };

  const renderResults = () => {
    const list = $('search-results');
    if (!list) return;
    list.replaceChildren(...results.map((item) => {
      const row = document.createElement('li');
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'search-hit';
      if (item.label) {
        const label = document.createElement('span');
        label.className = 'search-hit-label';
        label.textContent = item.label;
        hit.append(label);
      }
      const excerpt = document.createElement('span');
      excerpt.className = 'search-hit-excerpt';
      for (const part of excerptParts(item.excerpt, query)) {
        if (part.hit) {
          const mark = document.createElement('mark');
          mark.textContent = part.text;
          excerpt.append(mark);
        } else excerpt.append(part.text);
      }
      hit.append(excerpt);
      hit.addEventListener('click', () => { void view.goTo(item.cfi); });
      row.append(hit);
      return row;
    }));
  };

  $('search-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    query = String($('search-input')?.value ?? '').trim();
    if (query.length < 2) { setStatus('至少输入 2 个字符'); return; }
    results = [];
    renderResults();
    setStatus('搜索中…');
    const wholeBook = Boolean($('search-scope')?.checked);
    const index = wholeBook ? undefined : view.renderer.getContents()[0]?.index;
    try {
      for await (const result of view.search({ query, index })) {
        if (!panelOpen) break;
        if (result === 'done') break;
        if (result.progress != null) { setStatus(`搜索中… ${Math.round(result.progress * 100)}%`); continue; }
        if (result.subitems) {
          results.push(...normalizeSearchResults(result.subitems, SEARCH_RESULT_LIMIT - results.length)
            .map((item) => ({ ...item, label: result.label || '' })));
          renderResults();
          if (results.length >= SEARCH_RESULT_LIMIT) break;
        } else if (result.cfi) {
          results.push(...normalizeSearchResults([result], SEARCH_RESULT_LIMIT - results.length));
          renderResults();
        }
      }
    } finally {
      setStatus(results.length
        ? `找到 ${results.length} 处${results.length >= SEARCH_RESULT_LIMIT ? '（已截断）' : ''}`
        : '没有找到');
    }
  });

  /* ---------- 接线 ---------- */
  $('btn-search')?.addEventListener('click', () => setPanel(!panelOpen, 'search'));
  $('btn-marks')?.addEventListener('click', () => setPanel(!panelOpen, 'marks'));
  $('btn-close-panel')?.addEventListener('click', () => setPanel(false));

  view.addEventListener('load', () => { bindSelection(); reapply(); });
  bindSelection();
  reapply();
  renderMarks();

  return { setPanel, renderMarks, reapply };
}
