# 隐形牙套换新日程

一个无需后端的静态 PWA，用来查看隐形牙套换新日期，并导出带提前提醒的系统日历文件。

默认计划：

- 从 2026-05-25 开始佩戴第 1 副牙套
- 每 14 天更换一副
- 共 55 副
- 提前 2 天提醒

## 使用

直接打开 `index.html` 即可查看日程。为了获得 PWA 离线缓存和手机添加到主屏幕体验，建议用本地静态服务器打开：

```bash
python3 -m http.server 4173
```

然后访问 `http://localhost:4173`。

点击“同步到系统日历”会下载 `.ics` 文件。在 macOS、iPhone 或 Android 上打开该文件，即可导入系统日历或 Google Calendar 等日历应用。

## 部署到 GitHub Pages

仓库包含 GitHub Pages 自动部署配置。推送到 `main` 后，GitHub Actions 会自动发布站点。

首次使用时，在 GitHub 仓库中打开 `Settings` → `Pages`，将 `Build and deployment` 的 `Source` 设为 `GitHub Actions`。之后访问 Pages 提供的网址即可在 Mac、iPhone、安卓上使用。
