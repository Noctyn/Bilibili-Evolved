在功能面板与各页面/评论区头部增加全站评论区导出功能, 支持视频、动态流、图文/专栏（Opus）、番剧、音频、课程及显式 `type:oid`, 可将主评论与楼中楼子评论导出为带 UTF-8 BOM 的 CSV 文件（含公式注入防护）, 并提供 IP 属地 / 用户等级 / 性别比例等统计看板.

支持两种导出模式与多入口联动:

- **评论导出**: 在视频/番剧工具栏、动态/图文侧边栏、或任意评论区头部点击快捷入口, 也可在面板中输入链接 / BV 号 / 动态 ID / 专栏 cv 号 / 番剧 ep・ss 号或 `type:oid`, 按热度或时间排序导出评论区.
- **UP主批量**: 输入 UP 主 Mid 或主页链接, 批量导出其投稿视频的评论区.

支持楼中楼并发抓取、全局限速与随机抖动、一键中断并自动保存已抓部分数据, 且在组件设置中可按需开关页面与评论区内的快捷入口.

相关仓库: [独立组件仓库 (bilibili-evolved-comment-exporter)](https://github.com/Noctyn/bilibili-evolved-comment-exporter) · [独立油猴脚本版 (bilibili-comment-exporter)](https://github.com/Noctyn/bilibili-comment-exporter) ([Greasy Fork](https://greasyfork.org/zh-CN/scripts/582735)).
