/**
 * 电子书分发授权门禁的纯规则（无 IO，便于单测；IO 在 book-distribution-check.mjs）。
 *
 * fail-closed：一本电子书只有在满足其一时才允许进入构建产物——
 *   a) distribution-manifest.json 里 approval == "approved"（所有者逐本批准）；
 *   b) legacy-frozen.json 遗产冻结且内容哈希一致（2026-12-20 治理时的既有内容，只缩不增）。
 * 其余一律视为违规。AI 智能体不得擅自把 approval 改为 approved。
 */

export const VIOLATIONS = {
  MANIFEST_INVALID: 'MANIFEST_MISSING_OR_INVALID',
  FROZEN_INVALID: 'FROZEN_MISSING_OR_INVALID',
  UNREGISTERED_FILE: 'UNREGISTERED_FILE',
  FROZEN_HASH_MISMATCH: 'FROZEN_HASH_MISMATCH',
  FROZEN_NOT_IN_MANIFEST: 'FROZEN_NOT_IN_MANIFEST',
  FROZEN_GREW: 'FROZEN_GREW',
  UNAPPROVED_IN_CATALOG: 'UNAPPROVED_IN_CATALOG',
};

/**
 * @param {object} opts
 * @param {{books?: Array}} [opts.manifest] distribution-manifest.json 内容
 * @param {{books?: Array}} [opts.frozen] legacy-frozen.json 内容
 * @param {Array<{name: string, sha256: string}>} [opts.bookFiles] 磁盘上的电子书文件（含内容哈希）
 * @param {Array<{id: string, source_filename?: string, title?: string}>} [opts.catalog] 构建产物 catalog.json
 * @param {string[]|null} [opts.baselineFrozenIds] origin/main 上的冻结 id 基线（增长守卫；null = 跳过）
 * @returns {{violations: Array<{code: string, message: string}>, stats: object}}
 */
export function evaluateDistribution({ manifest, frozen, bookFiles = [], catalog = [], baselineFrozenIds = null }) {
  const violations = [];
  const push = (code, message) => violations.push({ code, message });

  if (!manifest || !Array.isArray(manifest.books)) {
    push(VIOLATIONS.MANIFEST_INVALID, '缺少有效的 distribution-manifest.json（或缺少 books 数组）');
  }
  if (!frozen || !Array.isArray(frozen.books)) {
    push(VIOLATIONS.FROZEN_INVALID, '缺少有效的 legacy-frozen.json（或缺少 books 数组）');
  }

  const manifestBooks = Array.isArray(manifest?.books) ? manifest.books : [];
  const frozenBooks = Array.isArray(frozen?.books) ? frozen.books : [];
  const frozenById = new Map(frozenBooks.map((b) => [b.published_id, b]));
  const manifestIds = new Set(manifestBooks.map((b) => b.published_id));

  // 1) 磁盘上的每个电子书文件：必须要么在授权清单登记、要么在冻结清单且哈希一致
  for (const file of bookFiles) {
    const inManifest = manifestBooks.some((b) => b.source_filename === file.name);
    const frozenEntry = frozenBooks.find((b) => b.source_filename === file.name);
    if (!inManifest && !frozenEntry) {
      push(VIOLATIONS.UNREGISTERED_FILE, `电子书文件未登记在任何清单：${file.name}（fail-closed：先由所有者批准或移出 book-library/books/）`);
      continue;
    }
    if (frozenEntry && frozenEntry.sha256 !== file.sha256) {
      push(
        VIOLATIONS.FROZEN_HASH_MISMATCH,
        `冻结书内容已变化（哈希不一致），须所有者重新审核：${file.name}\n    冻结哈希 ${frozenEntry.sha256}\n    当前哈希 ${file.sha256}`,
      );
    }
  }

  // 2) 冻结清单必须能与授权清单交叉核对（防止冻结了清单外的书）
  for (const entry of frozenBooks) {
    if (!manifestIds.has(entry.published_id)) {
      push(VIOLATIONS.FROZEN_NOT_IN_MANIFEST, `冻结清单条目未登记在授权清单：${entry.published_id} ${entry.source_filename ?? ''}`);
    }
  }

  // 3) 冻结清单只能缩小、不能增大（CI 提供 origin/main 基线时校验）
  if (Array.isArray(baselineFrozenIds)) {
    const baseline = new Set(baselineFrozenIds);
    for (const entry of frozenBooks) {
      if (!baseline.has(entry.published_id)) {
        push(VIOLATIONS.FROZEN_GREW, `冻结清单增大了（规则：只缩不增）：${entry.published_id} ${entry.source_filename ?? ''}`);
      }
    }
  }

  // 4) 构建产物里不得出现未授权书（approved 或 冻结且哈希一致 之外一律违规）
  for (const book of catalog) {
    const approved = manifestBooks.some((b) => b.published_id === book.id && b.approval === 'approved');
    const frozenEntry = frozenById.get(book.id);
    const file = bookFiles.find((f) => f.name === book.source_filename);
    const frozenOk = Boolean(frozenEntry) && (!file || frozenEntry.sha256 === file.sha256);
    if (!approved && !frozenOk) {
      push(VIOLATIONS.UNAPPROVED_IN_CATALOG, `构建产物含未授权书：${book.id} ${book.title ?? ''}`);
    }
  }

  return {
    violations,
    stats: {
      files: bookFiles.length,
      approved: manifestBooks.filter((b) => b.approval === 'approved').length,
      pending: manifestBooks.filter((b) => b.approval === 'pending').length,
      frozen: frozenBooks.length,
      catalog: catalog.length,
    },
  };
}
