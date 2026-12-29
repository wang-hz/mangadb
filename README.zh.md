# MangaDB

自托管漫画库服务器，提供 Web 管理界面和 OPDS 订阅支持。

[English](README.md)

## 功能特性

- 通过 Web 界面浏览和管理漫画
- 跨设备同步阅读进度、完成状态和历史记录，离线时保存进度，联网后自动重试同步
- 跨设备同步漫画和标签收藏，漫画库和标签列表均可筛选收藏
- 支持横向翻页、竖向翻页、纵向滚动和横向滚动，可选双页对开
- 标签体系，支持自定义标签类型；详情页内联编辑标签
- 批量操作：对某标签下的所有漫画批量设置出版日期或添加标签
- **批量导入**：拖放 ZIP/CBZ 压缩包或图片文件夹；自动解析文件名中的标题、社团、作者、活动、原作、出版日期和标签
- OPDS v1.2 订阅目录，兼容主流 e-reader 应用（KOReader、Moon+ Reader、Chunky、Panels 等）；用户菜单内置连接配置说明
- 通过 OPDS 下载 CBZ（ZIP）格式的漫画
- 用户认证，支持管理员/普通用户角色，首次使用引导创建初始管理员账号
- 管理员登录日志：查看登录历史，包含用户名、IP、User-Agent 及结果
- 在移动设备上[安装 PWA](#安装-pwa)
- 移动端响应式 UI，底部标签栏导航
- 多语言界面：简体中文、繁体中文、日本语、英文
- Docker 支持，镜像发布至 GitHub Container Registry

## 技术栈

- **后端**：Node.js、Express 5、TypeScript、Prisma ORM
- **数据库**：PostgreSQL
- **前端**：React 18、Ant Design、Vite
- **容器**：Docker，镜像发布至 GitHub Container Registry

## 运行要求

- Node.js 20+
- PostgreSQL

## 快速开始

```bash
# 安装依赖
npm install
cd web && npm install && cd ..

# 配置环境变量
cp .env.example .env
# 编辑 .env，填写 DATABASE_URL、PORT 和 DATA_DIR

# 执行数据库迁移
npx prisma migrate dev

# 启动后端（开发模式，支持热重载）
npm run dev

# 启动前端（另开终端）
npm run web:dev
```

开发时打开 `http://localhost:5173`，Vite 会把 API 请求转发至 `http://localhost:3000`。首次启动会跳转至初始化页面，创建管理员账号。

## 漫画收藏夹

在漫画库打开 **收藏夹**，可以新建、重命名或删除自己的收藏夹，点击名称即可查看夹内漫画。同一账号的收藏夹名称不能重复。创建时间和更新时间由服务器维护。

点击星标，勾选一个或多个收藏夹后保存。取消所有勾选即可取消收藏。删除收藏夹仅移除该夹内的收藏关系，其他夹中的收藏和漫画文件都会保留。修改收藏或收藏夹需要联网。

升级时，数据库迁移会为每个已有漫画收藏的账号创建独立的 `Default` 收藏夹，放入该账号仍在收藏的漫画。这个收藏夹也可以改名或删除。旧客户端添加新收藏时会使用或创建 `Default`，取消收藏时会移出所有收藏夹。标签收藏保持不变。

[升级前](docs/favorites/web-before.png) · [升级后](docs/favorites/web-after.png) · [管理收藏夹](docs/favorites/web-manage.png) · [选择多个收藏夹](docs/favorites/web-picker.png)

## 阅读设置

轻点画面中央可显示或隐藏控制栏。点击右上角的齿轮调整当前阅读方式，也可以从用户菜单进入「阅读设置」，为新打开的漫画设置默认模式。

- **轻点或滑动翻页**。横向翻页时轻点左右两侧，竖向翻页时轻点上下两端，也可以沿阅读方向滑动。四种模式都可以点缩略图、拖动进度条或点页码输入目标页。点击信息图标可查看漫画资料，返回漫画详情或原列表。
- **双指捏合**可在 1 至 4 倍之间缩放，双击默认放大到 2 倍，也可改为 3 倍或关闭。放大后单指拖动画面，点「1:1」还原。键盘可用 `+`、`-` 和 `0` 缩放或还原。
- **控制栏**默认 3 秒后隐藏，也可选择 5 秒或不自动隐藏。浏览器支持时，可开启「阅读时保持屏幕常亮」。

- **横向翻页和竖向翻页**支持单页、双页和自动布局。自动布局在横屏时显示双页，竖屏时显示单页。默认单独显示首张封面，关闭后从第 1、2 页开始配对。选择「完整显示」可查看整张图片，选择「铺满屏幕」可能裁切边缘。
- **翻页动画**可选无动画、平移、覆盖、揭开和淡入淡出。默认使用平移，速度可选快速（150 毫秒）、标准（默认，250 毫秒）或舒缓（400 毫秒）。修改效果或速度会自动预览，点击示例可重播。选择无动画会隐藏速度选项并保留上次选择。系统开启「减少动态效果」时直接切页。
- **纵向滚动和横向滚动**分别调节图片宽度和高度，都可以设置页间距。网页端横向滚动也支持鼠标滚轮。
- 阅读日漫时，可将横向翻页或横向滚动设为从右到左。竖向翻页始终向下推进，双页对开时可以单独选择左右顺序。

跨设备续读会同步原始页码和翻页或滚动模式。浏览器或已安装的 PWA 会在本地记住方向、布局、尺寸和翻页动画。例如在电脑上用双页阅读，换到手机后可以从同一页继续单页阅读。

[悬浮控制栏](docs/reader/web-controls.png) · [隐藏控制栏](docs/reader/web-reading.png) · [阅读设置](docs/reader/web-settings.png) · [翻页动画与交互](docs/reader/web-animation.png) · [覆盖翻页过程](docs/reader/web-cover.png) · [双页效果](docs/reader/web-spread.png)

## 安装 PWA

电脑和移动设备共用同一套 Web 客户端。你可以直接在浏览器中使用，也可以安装为渐进式 Web 应用（PWA）。请在设备上打开已部署的 MangaDB 服务器的 **HTTPS** 地址。Docker 镜像已包含 PWA。从源码部署时，运行 `npm run build:all` 后用 `npm start` 启动服务。

- **Android** — 在 [Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=zh-Hans) 中点击「更多 → 安装并创建快捷方式 → 安装」，按提示完成安装。
- **iPhone 和 iPad** — 在 Safari 的分享菜单中选择「添加到主屏幕」。iPad 上可能需要先点「查看更多」。如有「作为网页 App 打开」选项，请开启后点击「添加」。[iPhone 指南](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/ios) · [iPad 指南](https://support.apple.com/zh-cn/guide/ipad/ipad8f1f7a29/ipados)

### 从原生 App 切换

MangaDB 已停止发布 Android 和 iOS 原生 App。卸载旧版 App 前，请先联网打开旧版 App，等待同步完成。随后打开 PWA，用**同一账号登录同一台服务器**，核对阅读进度、完成状态、历史记录和收藏。PWA 无法读取旧版 App 中尚未同步的更改、本地下载的漫画或阅读偏好。

### 离线使用

PWA 会在本地保存阅读进度，恢复联网后自动重试同步。打开漫画、修改收藏或收藏夹需要联网。PWA 不提供整本离线下载。需要整本离线阅读时，可以通过 [OPDS](#opds) 阅读器下载 CBZ（ZIP）压缩包。下载的文件由外部阅读器管理。

不使用 Docker 部署时，升级前请运行 `npx prisma migrate deploy` 应用待执行的数据库迁移。冲突规则、接口及验证命令见[阅读进度同步说明](docs/reading-progress.md)。

## 环境变量

| 变量           | 默认值                                           | 说明                                   |
| -------------- | ------------------------------------------------ | -------------------------------------- |
| `DATABASE_URL` | `postgres://user:pass@localhost:5432/mangadb`    | PostgreSQL 连接字符串                  |
| `PORT`         | `3000`                                           | HTTP 监听端口                          |
| `DATA_DIR`     | `/data`                                          | 漫画文件根目录                         |
| `JWT_SECRET`   | `change-this-secret`                             | JWT 签名密钥，生产环境必须修改         |
| `CORS_ORIGIN`  | _(未设置)_                                       | 允许的 CORS 来源，多个用逗号分隔。生产环境留空；本地开发设为 `http://localhost:5173` |

## 数据目录

漫画图片直接存放在 `DATA_DIR`，漫画记录中的 `pages` 字段保存该目录下的相对路径。

### 网页端大文件导入

网页端使用保存在 `DATA_DIR/.uploads` 的可续传分片会话，因此不需要调大反向代理常见的 1 MiB 请求体限制。ZIP/CBZ 和图片文件夹均按 768 KiB 分片、单部漫画最多四路并发上传。未完成和失败会话从最后一次活动起保留 24 小时；已排队和处理中的会话不会按期限删除，进程重启后会自动恢复。每部漫画源文件最多 10 GiB、10000 页，ZIP 解压后的图片总量最多 20 GiB。分片齐全后由服务端异步解压和入库，页面轮询处理状态。

导入成功后，服务端会先删除上传分片和临时解压数据，再向网页端公开结果。网页端收到结果后会删除服务端会话；成功项目仍显示在当前页面，直到用户清除或离开。无人确认的成功结果最多兜底保留 24 小时。过期记录会立即从接口隐藏，并在应用启动时或每小时维护时从磁盘删除。“清除已完成”也会永久删除对应服务端会话，因此刷新后不会再次出现。

现有 `POST /api/admin/import/upload` multipart 接口及其字段和响应继续保留，供旧客户端使用。该接口仍是同步请求，受现有 Nginx 请求体和超时限制；网页端新上传使用分片会话接口。失败会话会保留源分片，直到重试、取消或过期。容器部署时请确保 `DATA_DIR` 使用持久化卷。

## Docker

推送 `v*` 标签会运行仅发布 Docker 的工作流，将 Web/API 合并镜像以 `linux/amd64` 平台发布至 GitHub Container Registry，同时更新版本标签和 `latest`：

```bash
git tag v0.5.0
git push origin v0.5.0
```

以上操作会生成 `ghcr.io/wang-hz/mangadb:v0.5.0` 和 `ghcr.io/wang-hz/mangadb:latest`。

```bash
docker run -d \
  -e DATABASE_URL=postgres://user:pass@db:5432/mangadb \
  -e DATA_DIR=/data \
  -e JWT_SECRET=your-secret \
  -v /your/manga:/data \
  -p 3000:3000 \
  ghcr.io/wang-hz/mangadb:latest
```

容器启动时会自动执行 `prisma migrate deploy`。

### Docker Compose 示例

```yaml
services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: manga
      POSTGRES_PASSWORD: manga
      POSTGRES_DB: mangadb
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U manga -d mangadb"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s

  app:
    image: ghcr.io/wang-hz/mangadb:latest
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    environment:
      DATABASE_URL: postgres://manga:manga@db:5432/mangadb
      DATA_DIR: /data
      JWT_SECRET: your-secret
    volumes:
      - /your/manga:/data
    ports:
      - "3000:3000"

volumes:
  pgdata:
```

## OPDS

OPDS v1.2 订阅目录地址：`/api/opds/v1.2/catalog`，使用 MangaDB 用户名和密码通过 HTTP Basic Auth 连接，无需额外配置。用户菜单 → **OPDS 配置** 内有常见 e-reader 应用的配置说明。

## 导入文件名规范

导入页面按以下规则自动解析文件名：

```
[YYYYMMDD] (活动) [社团 (作者)] 原始标题｜显示标题 (原作) [tag1][tag2].zip
```

- `[YYYYMMDD]` 或 `[YYYY-MM]` → 出版日期
- `(活动)` → 活动标签
- `[社团 (作者)]` → 社团和作者标签；`[作者]`（无括号）→ 仅作者
- `原始标题｜显示标题` → 以 `｜` 分隔原始标题和显示标题；无分隔符时两者相同
- 标题后的 `(原作)` → 原作标签
- `[tag]` → 额外标签（标签类型留空，默认为 `other`）

所有标签类型若不存在会自动创建。

## 生产部署

面向公网或生产环境部署时请注意：

- **务必放在反向代理（Nginx、Caddy 等）后面**，由代理终止 TLS，不要将 3000 端口直接暴露至公网。
- **设置强 `JWT_SECRET`**，默认值 `change-this-secret` 不安全。
- **修改默认数据库密码**，不要使用示例 Compose 文件中的 `manga`/`manga`。

## 构建

```bash
# 构建可安装的 Web 客户端和 API
npm run build:all

# 仅构建后端
npm run build

# 仅构建前端
npm run web:build
```

API 服务器从 `web/dist/` 提供构建好的 PWA。
