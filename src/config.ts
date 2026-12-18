/**
 * 应用级常量。
 *
 * 单独成模块的原因：`base` 同时被 vite.config.ts（构建期）与路由（运行期）使用，
 * 放在 main.tsx 里会让任何想核对它的测试被迫加载整个 DOM 入口。
 */

/** GitHub Pages 项目子路径。必须与 vite.config.ts 的 `base`（带尾斜杠）一致。 */
export const SITE_SLUG = 'uRead';

/** React Router 的 basename（不带尾斜杠）。 */
export const BASE_NAME = `/${SITE_SLUG}`;

/** vite.config.ts 的 base（带尾斜杠）。 */
export const SITE_BASE = `${BASE_NAME}/`;

/**
 * 站点变现配置。刻意集中在一处、全部可选：
 *   - supportUrl：赞赏/赞助页（爱发电、Buy Me a Coffee 等）。留空则不显示入口，
 *     绝不放编造的链接；拿到账号后填一行即可全站生效。
 *   - supportLabel：入口文案（默认「支持我」）。
 * 订阅入口不需要配置：RSS 地址是构建期确定的（/uRead/rss.xml）。
 */
export const SUPPORT_URL = '';
export const SUPPORT_LABEL = '支持我';
