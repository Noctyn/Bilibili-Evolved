在 B 站网页版各页面统一显示原生风格的 `IP属地` 信息，并在用户悬浮名片中展示可点击复制的数字 UID：

- **视频详情页**：播放量与发布时间旁显示投稿 IP 属地（免扫码授权）。
- **评论区与楼中楼**：主评论及子回复时间后方显示评论发布属地（需网页版已登录）。
- **动态与专栏**：动态流、动态详情及 Opus 专栏发布时间旁显示发布属地（视频动态免授权，图文动态需扫码授权）。
- **个人主页**：空间头部右侧显示账号常用 IP 属地标签（需扫码授权）。
- **用户悬浮名片**：评论区（Shadow DOM）、动态页及视频 UP 主悬浮名片统一样式展示无边框 `[IP] IP属地` 与可点击复制的 `[UID]`，带固定高度加载骨架屏避免卡片跳动（需扫码授权）。
- **顶栏个人头像卡片**：展开后在硬币与 B 币右侧同行显示账号 IP 属地（需扫码授权）。

内置纯前端 B 站 APP 扫码获取 `access_key` 设置弹窗（支持从功能面板「IP 属地设置」小组件或页面授权提示打开），`access_key` 仅保存在本地设置中。

相关项目：[独立油猴脚本版 (Noctyn/bili-ip)](https://github.com/Noctyn/bili-ip) · [Greasy Fork](https://greasyfork.org/zh-CN/scripts/609741) · [直链安装油猴脚本](https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js) · [组件仓库 (Noctyn/Bilibili-Evolved)](https://github.com/Noctyn/Bilibili-Evolved)
