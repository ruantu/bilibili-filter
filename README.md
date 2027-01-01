# bilibili 过滤大师

[![CI/CD](https://github.com/ruantu/bilibili-filter/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ruantu/bilibili-filter/actions/workflows/ci.yml)
[![Forks](https://img.shields.io/github/forks/ruantu/bilibili-filter?label=Forks)](https://github.com/ruantu/bilibili-filter/forks)
[![Stars](https://img.shields.io/github/stars/ruantu/bilibili-filter?label=Stars)](https://github.com/ruantu/bilibili-filter/stargazers)
[![最新版本](https://img.shields.io/github/v/release/ruantu/bilibili-filter?label=Release)](https://github.com/ruantu/bilibili-filter/releases/latest)

**[一键安装 bilibili 过滤大师](https://github.com/ruantu/bilibili-filter/releases/latest/download/bilibili-filter.user.js)** · 请先安装[篡改猴](https://www.tampermonkey.net/)等用户脚本管理器。

安装后刷新 B 站页面，在脚本管理器中打开以下菜单。

- **页面净化**　按当前页面调整顶栏、布局、播放器、评论区和主题等选项。
- **过滤设置**　视频、评论、动态和专栏各有一个开关，共用一份 UID 黑名单。关闭某个范围不会删除名单。

## 屏蔽和解除屏蔽

1. 打开「过滤设置」，启用需要的范围。初次使用默认开启视频和专栏，关闭评论和动态。
2. 右键单击支持的作者名，核对菜单里的 UID，再选择「屏蔽」。在其他已启用范围内，同一账号发布的内容也会隐藏。
3. 要解除屏蔽，打开「编辑 UID 黑名单」，删除对应行并保存。若页面上仍能看到该作者，也可以右键选择「解除屏蔽」。

编辑器每行填写一个正整数 UID，保存时自动去重。关闭编辑器会保存修改，取消请点「放弃修改」。

视频和专栏有多位作者时，可以单独操作点中的作者，也可以选择「屏蔽该作品已识别作者」。批量操作只添加菜单列出的 UID。任一已识别作者命中名单，该作品就会隐藏。

## 过滤范围

- **视频**　首页、新版分区、搜索、热门、每周必看、排行榜，以及播放页和播放列表的推荐视频。
- **评论**　视频、播放列表、番剧、动态、个人空间和活动页的评论与回复。
- **动态**　动态首页的「全部动态」和非直播页的顶栏动态。
- **专栏**　专栏搜索结果。

个人空间的视频和动态列表、只看某位作者的动态页不受影响。过滤推荐视频不会改变自动连播队列。

[常见问题](NOTE.md) · [更新记录](CHANGELOG.md) · [MIT 许可证](LICENSE)
