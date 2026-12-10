# GXCCZ 工具页源码备份

`en.gxccz.com` 下两个独立工具页的源码备份。这两个页面原为 Cloudflare Pages direct upload 项目，源码不在任何 Git 仓，2026-12-10 从**线上正式版**逐文件取回建仓。

## 页面

| 路径 | 线上 URL | 文件 |
|---|---|---|
| GEO Score | https://en.gxccz.com/geo-score/ | `geo-score/index.html`（HTML/CSS/JS 全内联） |
| TikTok Carousel Maker | https://en.gxccz.com/tiktok-carousel/ | `tiktok-carousel/index.html`、`app.js`、`assets/jszip.min.js` |

## 取回方式

```bash
curl -sL https://en.gxccz.com/geo-score/ -o geo-score/index.html
curl -sL https://en.gxccz.com/tiktok-carousel/ -o tiktok-carousel/index.html
curl -sL https://en.gxccz.com/tiktok-carousel/app.js -o tiktok-carousel/app.js
curl -sL https://en.gxccz.com/tiktok-carousel/assets/jszip.min.js -o tiktok-carousel/assets/jszip.min.js
```

取回时间：2026-12-10。文件与当时线上正式版字节一致。

## 部署说明（重要）

- 本仓库**仅作源码备份与版本管理**，不配置自动部署。原有 Cloudflare Pages 项目仍在运行，`en.gxccz.com` 的子路径路由保持原样。
- 修改本仓库文件**不会**自动更新线上。要上线需由用户确认后，手动上传到对应 Pages 项目或按新的部署方案执行。
- 不要在本仓库随意配置 CF Pages 自动部署覆盖线上，除非明确决定迁移且已核对路由/canonical/sitemap。

## SEO 备注

- 两页已收录于 `en.gxccz.com/sitemap.xml`，canonical 指向正式域名，首页各有卡片入口。
- `geo-score` 含 1 个 JSON-LD；`tiktok-carousel` 暂无 JSON-LD。两页均无 hreflang。
- 相关关键词文章见工作区 `网站SEO运营/keywords/`（site: `gxccz-en`），文章内链应指向上述正式 URL。
