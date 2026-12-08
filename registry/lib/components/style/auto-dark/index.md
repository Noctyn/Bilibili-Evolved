让 B 站官方深色模式（`theme_style`）实时跟随操作系统 / 浏览器的深浅色偏好（`prefers-color-scheme`），并与 Bilibili-Evolved 的界面主题（如自带的「深色模式（简化版）」`integratedDarkMode`）自动保持同步。

- **实时无刷新跟随系统**：监听 `prefers-color-scheme` 变化，实时对齐 B 站 `theme_style` Cookie、`localStorage`、`html.bili_dark` / `html.dark`、`#__css-map__` 样式表并派发 `biliThemeChange` 事件。
- **首屏与 CSR 防白屏**：通过内置提前注入插件与 `instantStyles` 在 `document-start` 阶段同时覆盖 `html`、`body`、`#app` 及 `#app::before`，并在动态页（`t.bilibili.com`）与个人空间（`space.bilibili.com`）等待 CSR 样式就绪后平滑交还控制权，消除首屏及跳转白屏闪烁。
- **原生菜单集成与快捷开关**：在 B 站顶栏头像「主题」子菜单自动注入「跟随系统」开关（支持键盘 `Enter` / `Space` 无障碍操作），并在 Bilibili-Evolved 功能面板提供快捷状态切换小组件。
- **尊重手动切换**：当检测到用户在页面上手动点击 B 站官方深浅色开关时自动让位进入「手动接管」，接管时长可在组件选项中配置（系统下次变化 / 30 分钟 / 2 小时 / 直到手动恢复）。

相关项目：[独立油猴脚本版 (Noctyn/bilibili-auto-dark)](https://github.com/Noctyn/bilibili-auto-dark)（[一键安装脚本](https://raw.githubusercontent.com/Noctyn/bilibili-auto-dark/main/bilibili-auto-dark.user.js) · [问题反馈](https://github.com/Noctyn/bilibili-auto-dark/issues)） · [组件仓库 (Noctyn/Bilibili-Evolved)](https://github.com/Noctyn/Bilibili-Evolved)
