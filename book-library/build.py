#!/usr/bin/env python3
"""扫描本机合法 EPUB/PDF → 产出可部署到 GitHub Pages 子路径的静态书库。

设计边界（不要越过）：
  * 只扫描 `book-library/books/` 里的文件，**不下载任何书**、不联网。
  * 只做静态产物：目录 JSON + 阅读页 + 书文件副本。没有服务端、没有账号、没有密钥。
  * **分发授权 fail-closed**：只有 distribution-manifest.json 里 approval=approved
    的书才进产物；清单缺失/损坏直接拒绝构建。未批准宁可书库为空。
  * 版权由放书的人负责：README 里写明「只放你有权公开分发的书」。
  * 大文件硬线：GitHub 单文件 >100 MiB 直接拦截、>50 MiB 告警；超线拒绝生成并点名文件。

产物：uRead/dist/books/{library.html,reader.html,catalog.json,books/*,vendor/foliate-js/*,js/*,css/*}
注意：index.html 由 scripts/build-books-index.mjs 生成，避免覆盖。
"""

from __future__ import annotations

import hashlib
import html
import json
import pathlib
import re
import shutil
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent
REPO = ROOT.parent
BOOKS_IN = ROOT / "books"
VENDOR_IN = ROOT / "vendor" / "foliate-js"
DIST = REPO / "dist" / "books"
MANIFEST = ROOT / "distribution-manifest.json"
FROZEN = ROOT / "legacy-frozen.json"
WARN_MIB = 50
HARD_MIB = 100

EPUB_TITLE = re.compile(r"<dc:title[^>]*>(.*?)</dc:title>", re.S | re.I)
EPUB_AUTHOR = re.compile(r"<dc:creator[^>]*>(.*?)</dc:creator>", re.S | re.I)
EPUB_LANG = re.compile(r"<dc:language[^>]*>(.*?)</dc:language>", re.S | re.I)
PDF_NAME = re.compile(r"《([^》]+)》\s*[-—_]?\s*(.*)")
PDF_PAGE = re.compile(rb"/Type\s*/Page[^s]")


def plain(value: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", value)).strip()


def epub_meta(path: pathlib.Path) -> dict:
    cover = None
    with zipfile.ZipFile(path) as archive:
        container = archive.read("META-INF/container.xml").decode("utf-8", "replace")
        opf = re.search(r'full-path="([^"]+)"', container)
        if not opf:
            raise ValueError("META-INF/container.xml 里找不到 OPF 路径")
        manifest = archive.read(opf.group(1)).decode("utf-8", "replace")
        cover_id = re.search(r'<meta[^>]+name=["\']cover["\'][^>]+content=["\']([^"\']+)', manifest, re.I)
        cover_href = None
        if cover_id:
            item = re.search(r'<item[^>]+id=["\']' + re.escape(cover_id.group(1)) + r'["\'][^>]+href=["\']([^"\']+)', manifest, re.I)
            cover_href = item.group(1) if item else None
        if not cover_href:
            item = re.search(r'<item[^>]+href=["\']([^"\']+)["\'][^>]+properties=["\'][^"\']*cover-image', manifest, re.I)
            cover_href = item.group(1) if item else None
        if cover_href:
            base = pathlib.posixpath.dirname(opf.group(1))
            name = pathlib.posixpath.normpath(pathlib.posixpath.join(base, cover_href))
            try:
                data = archive.read(name)
                ext = pathlib.Path(name).suffix.lower() or '.jpg'
                if ext not in ('.jpg', '.jpeg', '.png', '.webp'):
                    ext = '.jpg'
                cover = (data, ext)
            except KeyError:
                cover = None
    pick = lambda rx: plain(rx.search(manifest).group(1)) if rx.search(manifest) else ""
    return {
        "title": pick(EPUB_TITLE) or path.stem,
        "author": pick(EPUB_AUTHOR),
        "language": pick(EPUB_LANG),
        "pages": None,
        "cover": cover,
    }


def pdf_meta(path: pathlib.Path) -> dict:
    # 58 MB 的书不整本训进内存：只看前 2 MB 找嵌入元数据，页数用流式计数。
    head = path.open("rb").read(2_000_000)
    title = author = ""
    for key in (b"/Title", b"/Author"):
        match = re.search(re.escape(key) + rb"\s*\(([^)]{0,200})\)", head)
        if match:
            value = match.group(1).decode("utf-8", "replace").strip()
            if key == b"/Title":
                title = value
            else:
                author = value
    if not title:
        named = PDF_NAME.match(path.stem)
        title = f"《{named.group(1)}》" if named else path.stem
        author = author or (named.group(2).strip() if named and named.group(2) else "")
    pages = 0
    with path.open("rb") as handle:
        while chunk := handle.read(8 << 20):
            pages += len(PDF_PAGE.findall(chunk))
    return {"title": title, "author": author, "language": "", "pages": pages or None}


def related_notes(title: str, author: str, notes: list[dict]) -> list[dict]:
    """按书名/作者找出相关公开笔记；匹配不到就留空，不编造关联。"""
    def norm(value: str) -> str:
        return re.sub(r"[^\w\u4e00-\u9fff]", "", value).lower()
    wanted = norm(title)
    hits = []
    for note in notes:
        hay = norm(note.get("title", "")) + norm(note.get("author", ""))
        if wanted and (wanted in hay or hay in wanted) or (author and norm(author) in hay):
            hits.append({"slug": note["slug"], "title": note["title"]})
        if len(hits) >= 5:
            break
    return hits


def load_approvals() -> dict[str, dict]:
    """分发授权清单 → {source_filename: record}。fail-closed：

    清单缺失或损坏直接拒绝构建；只有 approval == "approved" 的书允许进产物。
    未获逐本批准前，宁可书库为空，也不把未授权文件推上线。
    """
    if not MANIFEST.exists():
        raise SystemExit(
            f"拒绝生成：缺少分发授权清单 {MANIFEST.name}。\n"
            "电子书必须逐本登记 approval=approved 才能进入发布产物（fail-closed）。"
        )
    try:
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise SystemExit(f"拒绝生成：分发授权清单损坏（{error}）。先修清单再构建。") from error
    books = manifest.get("books")
    if not isinstance(books, list):
        raise SystemExit("拒绝生成：分发授权清单缺少 books 数组。")
    approvals = {}
    for entry in books:
        name = str(entry.get("source_filename", ""))
        if name:
            approvals[name] = entry
    return approvals


def load_frozen() -> dict[str, str]:
    """遗产冻结清单 → {published_id: sha256}。

    2026-12-20 P0 治理时已在线上发布的书冻结在此：内容以哈希锁死，
    清单只能缩小、不能增大（CI growth-guard 校验）。清单缺失或损坏
    直接拒绝构建——宁可停下，也不让未授权内容趁虚而入。
    """
    if not FROZEN.exists():
        raise SystemExit(
            f"拒绝生成：缺少遗产冻结清单 {FROZEN.name}。\n"
            "既有书籍须逐本登记冻结哈希，或在 distribution-manifest.json 登记 approval=approved（fail-closed）。"
        )
    try:
        frozen = json.loads(FROZEN.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise SystemExit(f"拒绝生成：遗产冻结清单损坏（{error}）。先修清单再构建。") from error
    books = frozen.get("books")
    if not isinstance(books, list):
        raise SystemExit("拒绝生成：遗产冻结清单缺少 books 数组。")
    pins = {}
    for entry in books:
        book_id = str(entry.get("published_id", ""))
        digest = str(entry.get("sha256", ""))
        if book_id and digest:
            pins[book_id] = digest
    return pins


def scan() -> list[dict]:
    if not BOOKS_IN.exists():
        return []
    approvals = load_approvals()
    frozen_pins = load_frozen()
    notes_path = REPO / "public" / "notes" / "notes.json"
    notes = json.loads(notes_path.read_text(encoding="utf-8")) if notes_path.exists() else []
    records = []
    for path in sorted(BOOKS_IN.iterdir()):
        if not path.is_file() or path.suffix.lower() not in (".epub", ".pdf"):
            continue
        book_id = hashlib.sha256(path.name.encode()).hexdigest()[:12]
        entry = approvals.get(path.name)
        approved = entry is not None and entry.get("approval") == "approved"
        if not approved:
            pin = frozen_pins.get(book_id)
            if pin is None:
                reason = "未在授权清单登记" if entry is None else f"授权状态 {entry.get('approval', '未知')}"
                print(f"  跳过（{reason}，且不在遗产冻结清单）：{path.name}")
                continue
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            if digest != pin:
                raise SystemExit(
                    f"拒绝生成：{path.name} 内容与遗产冻结哈希不一致。\n"
                    f"  冻结哈希：{pin}\n  当前哈希：{digest}\n"
                    "内容已变化：须所有者重新审核——更新 legacy-frozen.json 的哈希，"
                    "或在 distribution-manifest.json 登记 approval=approved。"
                )
        size = path.stat().st_size
        mib = size / 1024 / 1024
        if mib > HARD_MIB:
            raise SystemExit(f"拒绝生成：{path.name} 有 {mib:.1f} MiB，超过 GitHub 单文件 {HARD_MIB} MiB 硬线")
        if mib > WARN_MIB:
            print(f"  警告：{path.name} 有 {mib:.1f} MiB，GitHub 会告警；建议压缩或改用 Release 外链")
        fmt = path.suffix.lower()[1:]
        meta = epub_meta(path) if fmt == "epub" else pdf_meta(path)
        if meta.get("cover"):
            cover_dir = ROOT / "covers"
            cover_dir.mkdir(exist_ok=True)
            (cover_dir / f"{book_id}{meta['cover'][1]}").write_bytes(meta["cover"][0])
        rights_basis = (entry or {}).get("rights_basis") or "由放书人声明合法持有并有权公开分发；本站不承担版权责任"
        if not approved:
            rights_basis += "；遗产冻结：2026-12-20 前已发布内容，待所有者逐本确认"
        records.append({
            "id": book_id,
            "title": meta["title"],
            "author": meta["author"],
            "language": meta["language"],
            "format": fmt,
            "size_bytes": size,
            "pages_estimate": meta["pages"],
            "path": f"books/{book_id}.{fmt}",
            "source_filename": path.name,
            "cover": f"covers/{book_id}{meta['cover'][1]}" if meta.get("cover") else "",
            "related_notes": related_notes(meta["title"], meta["author"], notes),
            "rights": rights_basis,
            "approved": approved,
            "rights_status": "approved" if approved else "legacy_frozen",
        })
        status = "已批准" if approved else "遗产冻结"
        print(f"  收录（{status}）：{meta['title'][:36]}｜{fmt}｜{mib:.1f} MiB")
    return records


def write_outputs(records: list[dict]) -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    (DIST / "books").mkdir(parents=True)
    (DIST / "vendor").mkdir(parents=True)
    if (ROOT / "covers").exists():
        shutil.copytree(ROOT / "covers", DIST / "covers", dirs_exist_ok=True)
    for record in records:
        shutil.copy2(BOOKS_IN / record["source_filename"], DIST / record["path"])
    if VENDOR_IN.exists():
        shutil.copytree(VENDOR_IN, DIST / "vendor" / "foliate-js",
                        ignore=shutil.ignore_patterns("tests", "*.md", "*.json", "rollup*", "eslint*"))
    else:
        raise SystemExit("缺少 foliate-js vendor；先在 book-library/ 里执行 npm install")

    # 阅读器新增资源：沉浸式阅读 + 听书（Pages 上以相对路径加载）。
    for name in ('js', 'css'):
        source = ROOT / name
        if not source.is_dir():
            raise SystemExit(f"缺少阅读器资源目录：{name}")
        shutil.copytree(source, DIST / name, dirs_exist_ok=True)

    payload = json.dumps(records, ensure_ascii=False, indent=2)
    (DIST / "catalog.json").write_text(payload, encoding="utf-8")
    version = hashlib.sha256(payload.encode()).hexdigest()[:16]
    (DIST / "manifest.json").write_text(
        json.dumps({"version": version, "count": len(records)}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    rows = "\n".join(
        '<li>{cover}<a href="reader.html?id={id}">{title}</a><span>{author} · {fmt} · {mib:.1f} MiB{pages}</span>'
        '<a class="download" href="{path}" download>下载原文</a>{related}</li>'.format(
            id=html.escape(r["id"]),
            title=html.escape(r["title"]),
            author=html.escape(r["author"] or "作者未标注"),
            fmt=r["format"].upper(),
            mib=r["size_bytes"] / 1024 / 1024,
            pages=f" · 约 {r['pages_estimate']} 页（估算）" if r["pages_estimate"] else "",
            path=html.escape(r["path"]),
            cover=(f'<img class="cover" src="{html.escape(r["cover"])}" alt="">'
                   if r.get("cover") else ""),
            related=("　相关笔记：" + "、".join(
                f'<a href="/uRead/read/{html.escape(n["slug"])}">{html.escape(n["title"])}</a>'
                for n in r.get("related_notes", []))) if r.get("related_notes") else "",
        )
        for r in records
    ) or "<li>书库还没有书。</li>"
    (DIST / "library.html").write_text(INDEX_HTML.format(rows=rows, count=len(records), SITE_NAV=SITE_NAV), encoding="utf-8")
    reader = (ROOT / "reader.html").read_text(encoding="utf-8")
    assert "<!--SITE_NAV-->" in reader, "阅读器缺少站点导航占位符"
    (DIST / "reader.html").write_text(reader.replace("<!--SITE_NAV-->", SITE_NAV), encoding="utf-8")
    assert 'id="book-search"' in (DIST / "library.html").read_text(encoding="utf-8"), "书库搜索框没进产物"
    print(f"书库已生成：{len(records)} 本，版本 {version}，产物 {DIST}")



# 与 React 顶部栏共用的站点导航，单一来源，供书库目录与阅读器一起注入。
SITE_NAV = (ROOT / "site-nav.html").read_text(encoding="utf-8")

INDEX_HTML = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark">
<title>电子书库 · uRead</title>
<style>
body{{font-family:system-ui,-apple-system,"PingFang SC",sans-serif;margin:0;padding:0;color:light-dark(#1f2937,#f1f5f9);background:light-dark(#fff,#0f172a)}}
.uread-page{{max-width:860px;margin:2rem auto;padding:0 1rem}}
h1{{font-size:1.8rem}} ul{{list-style:none;padding:0}} li{{border:1px solid light-dark(#e5e7eb,#334155);border-radius:12px;padding:1rem;margin:.75rem 0}}
a{{color:light-dark(#1d4ed8,#93c5fd);text-decoration:underline}} a:hover{{text-decoration:underline}}
li span{{display:block;color:light-dark(#6b7280,#cbd5e1);font-size:.9rem;margin:.35rem 0}}
.cover{{float:left;width:72px;height:100px;object-fit:cover;margin:0 1rem 1rem 0;border-radius:6px}}
li:after{{content:"";display:block;clear:both}}
.download{{font-size:.85rem}} footer{{margin-top:2rem;color:light-dark(#6b7280,#cbd5e1);font-size:.8rem}}
input[type=search]{{width:100%;max-width:24rem;padding:.55rem .8rem;border:1px solid light-dark(#d1d5db,#475569);border-radius:.5rem;font:inherit;margin:.5rem 0 1rem;background:light-dark(#fff,#1e293b);color:inherit}}
.sr-only{{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}
@media(max-width:640px){{h1{{font-size:1.5rem}} li{{padding:.8rem}}}}
</style>
</head>
<body>
{SITE_NAV}
<main class="uread-page">
<h1>可在线阅读的电子书</h1>
<p>共 {count} 本。点击书名在线阅读；EPUB 在浏览器里排版，PDF 用浏览器自带阅读器。</p>
<label for="book-search" class="sr-only">搜索书名或作者</label>
<input id="book-search" type="search" placeholder="搜索书名或作者" aria-label="搜索书名或作者" autocomplete="off">
<ul id="book-list">{rows}</ul>
<script>
  const q = document.getElementById('book-search');
  q.value = new URLSearchParams(location.search).get('q') || '';
  q.dispatchEvent(new Event('input'));
  q.addEventListener('input', () => {{
    const word = q.value.trim().toLowerCase();
    for (const li of document.querySelectorAll('#book-list li')) {{
      li.hidden = !!word && !li.textContent.toLowerCase().includes(word);
    }}
  }});
</script>
<footer>只收录放书人声明有权公开分发的书。GitHub 对单文件 >50 MiB 会告警、>100 MiB 直接拦截。</footer>
</main>
</body>
</html>
"""


def budget_check() -> None:
    """ Pages 仓库预算：公开产物（笔记音频 + 书）不超过 300 MiB。 """
    total = 0
    for folder in (REPO / "public" / "audio", BOOKS_IN):
        if folder.exists():
            total += sum(p.stat().st_size for p in folder.iterdir() if p.is_file())
    mib = total / 1024 / 1024
    print(f"  体积预算：{mib:.1f} MiB / 300 MiB")
    if mib > 300:
        raise SystemExit("体积超预算：请先压缩音频或把大书改放到 GitHub Release 再外链")


def main() -> int:
    print("扫描书库：")
    budget_check()
    records = scan()
    write_outputs(records)
    return 0


if __name__ == "__main__":
    sys.exit(main())
