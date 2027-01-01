# 登哥快跑

《登哥快跑》是一款 3D 无尽跑酷游戏：在三条道路间切换、跳过路障或滑过横杆，收集 500 张卡片后进入二中决战剧情。

## 操作

- ← / → 或 A / D：左右换道
- ↑ / W / 空格：跳跃
- ↓ / S：滑铲
- P / Esc：暂停
- 手机或平板：左右滑动换道，上滑跳跃，下滑滑铲；也可使用屏幕按钮

累计卡片和最佳距离保存在当前浏览器中。决战视频位于 `public/battle.mp4`；替换该文件即可使用自己的视频，未提供可播放视频时会显示占位画面。

背景音乐文件是 `public/bgm.mp3`。跑步开始时循环播放，暂停、结束或静音时会同步停止/静音；替换音乐时请保留 MP3 格式和文件名。

## GitHub Pages

推送到 `main` 后，`.github/workflows/deploy-pages.yml` 会自动构建并部署。首次部署前，在仓库 **Settings → Pages → Build and deployment** 中将来源设为 **GitHub Actions**；部署完成后，Pages 页面会显示可直接打开游玩的链接。
https://wcnmb114514-gif.github.io/pigbro-runfast/
