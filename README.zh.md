# MangaDB

自托管漫画库服务器，提供 Web 管理界面和 OPDS 订阅支持。

[English](README.md)

## 功能特性

- 通过 Web 界面浏览和管理漫画
- 网页、Android 和 iOS 同步漫画和标签收藏，漫画库和标签列表均可筛选收藏
- 网页、Android 和 iOS 阅读器均支持横向翻页、竖向翻页、纵向滚动和横向滚动，可选双页对开
- 标签体系，支持自定义标签类型；详情页内联编辑标签
- 批量操作：对某标签下的所有漫画批量设置出版日期或添加标签
- **批量导入**：拖放 ZIP/CBZ 压缩包或图片文件夹；自动解析文件名中的标题、社团、作者、活动、原作、出版日期和标签
- OPDS v1.2 订阅目录，兼容主流 e-reader 应用（KOReader、Moon+ Reader、Chunky、Panels 等）；用户菜单内置连接配置说明
- 以 ZIP 格式下载漫画
- 用户认证，支持管理员/普通用户角色，首次使用引导创建初始管理员账号
- 管理员登录日志：查看登录历史，包含用户名、IP、User-Agent 及结果
- PWA 支持，可安装至移动设备主屏
- 移动端响应式 UI，底部标签栏导航
- 原生 Android/iPhone 客户端，支持漫画与标签浏览、详情以及翻页/连续滚动阅读
- 多语言界面：简体中文、繁体中文、日本语、英文
- Docker 支持，镜像发布至 GitHub Container Registry

## 技术栈

- **后端**：Node.js、Express 5、TypeScript、Prisma ORM
- **数据库**：PostgreSQL
- **前端**：React 18、Ant Design、Vite
- **移动端**：Expo SDK 55、React Native、Expo Router、TanStack Query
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

服务默认运行在 `http://localhost:3000`。首次启动会跳转至初始化页面，创建管理员账号。

## 漫画收藏夹

在漫画库打开 **收藏夹**，可以新建、重命名或删除自己的收藏夹，点击名称即可查看夹内漫画。同一账号的收藏夹名称不能重复。创建时间和更新时间由服务器维护。

点击网页的星标或 App 的心形图标，勾选一个或多个收藏夹后保存。取消所有勾选即可取消收藏。删除收藏夹仅移除该夹内的收藏关系，其他夹中的收藏和漫画文件都会保留。App 离线时可以更改漫画所属的已有收藏夹，联网后自动同步。新建、重命名和删除收藏夹需要联网。

升级时，数据库迁移会为每个已有漫画收藏的账号创建独立的 `Default` 收藏夹，放入该账号仍在收藏的漫画。这个收藏夹也可以改名或删除。旧客户端添加新收藏时会使用或创建 `Default`，取消收藏时会移出所有收藏夹。标签收藏保持不变。

[升级前](docs/favorites/web-before.png) · [升级后](docs/favorites/web-after.png) · [管理收藏夹](docs/favorites/web-manage.png) · [选择多个收藏夹](docs/favorites/web-picker.png)

## 阅读设置

在网页阅读器中点击右上角的齿轮，在 App 中点击阅读器顶部的调节图标，也可以从 **设置 → 阅读设置** 修改 App 默认值。

- **横向翻页和竖向翻页**支持单页、双页和自动布局。自动布局在横屏时显示双页，竖屏时显示单页。默认单独显示首张封面，关闭后从第 1、2 页开始配对。选择「完整显示」可查看整张图片，选择「铺满屏幕」可能裁切边缘。
- **翻页动画**可选无动画、平移、覆盖、揭开和淡入淡出。默认使用平移，速度可选快速（150 毫秒）、标准（默认，250 毫秒）或舒缓（400 毫秒）。修改效果或速度会自动预览，点击示例可重播。选择无动画会隐藏速度选项并保留上次选择。系统开启「减少动态效果」时直接切页。
- **纵向滚动和横向滚动**分别调节图片宽度和高度，都可以设置页间距。网页端横向滚动也支持鼠标滚轮。
- 阅读日漫时，可将横向翻页或横向滚动设为从右到左。竖向翻页始终向下推进，双页对开时可以单独选择左右顺序。

跨设备续读会同步原始页码和翻页或滚动模式。方向、布局、尺寸和翻页动画由各浏览器或 App 独立记忆。例如在电脑上用双页阅读，换到手机后可以从同一页继续单页阅读。

[网页阅读设置](docs/reader/web-settings.png) · [翻页动画设置](docs/reader/web-animation.png) · [覆盖翻页过程](docs/reader/web-cover.png) · [双页效果](docs/reader/web-spread.png)

## Expo 移动端

`mobile/` 下是独立的 Android/iPhone 客户端，双端应用标识均为 `top.wanghaizhou.mangadb`。界面使用简体中文，支持服务器配置、登录、漫画与标签浏览、漫画详情、翻页与连续滚动阅读、按服务器与账号隔离的离线下载、收藏、最近阅读、跨设备同步阅读进度、设置和退出。

管理功能在 Web 界面提供。阅读位置、完成状态、最近阅读和收藏会通过认证后端在网页、Android 和 iOS 之间自动同步。移动端的离线阅读和收藏操作先保存在本机，重新联网后按操作时间合并。已有的移动端漫画收藏在升级后首次成功连接时导入。下载和阅读偏好保留在各设备。

升级前运行 `npx prisma migrate deploy` 应用新增数据库迁移，再重新构建服务端和客户端。详见[阅读进度同步说明](docs/reading-progress.md)，包含冲突规则、旧进度迁移、接口及验证命令。

### 移动端环境

- Node.js 20 系列的 20.19.4 或更高版本；本项目已使用 Node.js 20.20.2 验证
- Android Studio 自带或独立的 JDK 17、Android SDK Platform 36、Build Tools 36.0.0、NDK 27.1.12297006 和 CMake 3.22.1
- iOS Simulator 构建需要 Xcode 26.2 和 CocoaPods

移动端依赖需要单独安装；安装仓库根目录依赖不会创建 `mobile/node_modules`：

```bash
npm --prefix mobile ci
```

版本要求遵循 [Expo SDK 55 兼容矩阵](https://docs.expo.dev/versions/v55.0.0/)。缺少 Platform 36 或 Build Tools 36.0.0 时，请参考 [Android SDK 36 配置说明](https://developer.android.com/about/versions/16/setup-sdk)。接受 Android SDK 许可后，首次 Gradle 构建可自动安装固定版本的 NDK 和 CMake。

### 开发与服务器连接

在两个终端分别启动 API 和 Expo：

```bash
npm run dev
npm run mobile:dev
```

使用 `npm run mobile:android` 或 `npm run mobile:ios` 生成并运行本地原生工程。常用服务器地址如下：

- Android Emulator：`http://10.0.2.2:3000`
- iOS Simulator：`http://localhost:3000`
- 同一 Wi-Fi 下的真机：`http://<电脑局域网-IP>:3000` 或 `.local` 主机名

公网服务器必须使用可信 HTTPS。应用会拒绝公共 HTTP，直接允许 loopback HTTP，私网 IP 或 `.local` 的 HTTP 需确认明文风险后才能保存；自签名 HTTPS 的证书错误不会被绕过。iOS 首次连接局域网服务器时会请求本地网络权限。Android 原生层为本地开发开放明文流量，公共 HTTP 限制由应用的地址校验执行。

### 验证

```bash
npm run mobile:typecheck
npm run mobile:test
cd mobile && npx expo install --check
```

根目录的 `npm run build:all` 只构建 Web 与 API；原生应用需使用下方命令单独构建。

### 自动发布移动端

推送 `mobile-v*` 标签会运行独立的移动端发布工作流。例如：

```bash
git tag mobile-v0.2.0
git push origin mobile-v0.2.0
```

工作流会验证 Expo 项目、构建两个平台，并创建名为 `MangaDB Mobile 0.2.0` 的 GitHub Release，其中包含：

- `mangadb-0.2.0.apk`：使用 Expo 模板调试密钥签名的 Android 测试 APK
- `mangadb-0.2.0.ipa`：未签名的 iOS 真机应用

应用内版本来自标签，原生构建号使用 GitHub Actions 的运行编号。APK 用于 Android 侧载；IPA 必须使用有效的 Apple 证书和 provisioning profile 重新签名后才能安装到 iPhone 真机，不能直接提交 App Store。

### Android 测试 APK

Release 构建需要 JDK 17。在 macOS 上可以直接选择 Android Studio 自带的运行时：

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
npm run mobile:build:android
```

产物位于 `mobile/android/app/build/outputs/apk/release/app-release.apk`，可使用 `adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk` 安装。该 APK 使用 Expo 模板的调试密钥签名，仅用于本地测试，不是应用商店发行包。

### iOS Simulator Release

```bash
npm run mobile:build:ios
```

如需指定 Simulator，先执行 `xcrun simctl list devices available`，再运行 `npm --prefix mobile run build:ios:simulator -- --device <Simulator-UUID>`。该命令会构建、安装并启动 Release Simulator 应用，不会生成 IPA。`.app` 通常位于 `~/Library/Developer/Xcode/DerivedData/MangaDB-*/Build/Products/Release-iphonesimulator/MangaDB.app`。

Simulator 构建不需要 Apple 开发者账号；iPhone 真机安装和 IPA 输出需要 Apple 签名与 provisioning，不在本轮交付范围内。

### Continuous Native Generation

`mobile/android/` 和 `mobile/ios/` 是已忽略的生成目录。原生构建脚本会执行 clean Expo prebuild，因此不要在这些目录中保存持久修改。后续 clean Android 构建会删除之前的 Android 产物；如需保留 APK，请在 Android 重建前复制到其他位置。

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

以上操作会生成 `ghcr.io/wang-hz/mangadb:v0.5.0` 和 `ghcr.io/wang-hz/mangadb:latest`。Docker 发布与 `mobile-v*` 移动端发布相互独立，不会互相触发。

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
# 构建全部（前端 + 后端）
npm run build:all

# 仅构建后端
npm run build

# 仅构建前端
npm run web:build
```

移动端构建见 [Expo 移动端](#expo-移动端)，并且不会包含在 `build:all` 中。
