# 开发与内容维护

类型检查通过 npm 别名直接调用 TypeScript 7 编译器。ESLint 的类型分析仍依赖 TypeScript 6 的 JavaScript API，升级时分别核对编译器和 typescript-eslint 的支持范围。

本地环境和启动步骤见 [README 的本地预览](../README.md#本地预览)。工程只维护 `main` 分支，开发与发布都使用该分支。

ESLint、Prettier、TypeScript、Vite 通用配置由 [JS Config](https://github.com/allurx/allurx-build/tree/main/js-config) 维护，通过 npm 包 `@allurx/js-config` 接入。工程在 [package.json](../package.json) 中直接声明所用工具的精确版本，并保留源码范围、许可证构建插件和部署目标；依赖更新遵循[共享依赖更新指南](https://github.com/allurx/allurx-build/blob/main/docs/dependency-updates.md)。

## 检查与构建产物预览

完成修改后，运行完整检查和构建，再通过 Wrangler 预览构建产物：

```sh
npm run verify
npm run preview
```

`verify` 依次运行 `check`（格式、ESLint 和 TypeScript 检查）和 `build`（Vite 生产构建）。[CI](deployment.md#github-actions-自动部署) 还会单独运行 Wrangler dry-run 验证部署配置。`preview` 读取 `dist/`，用于检查 Cloudflare 静态资源。修改源码后需要重新构建。如果新生成的哈希文件已在 `dist/` 中却仍返回 404，重启预览再检查。其他命令见 [package.json](../package.json)。

本地开发和预览不需要生产凭据。向 `main` 推送会触发生产部署，推送前应完成验证并核对[部署准备](deployment.md#首次发布准备)。

[Vite 配置](../vite.config.ts)将 Three.js 与场景代码分包，并在 [`public/_headers`](../public/_headers) 的基础上为构建生成的资源逐个添加长期缓存规则。保持构建资源文件名中的内容哈希，避免更新后浏览器继续使用旧文件。调整分包或缓存时，通过 Wrangler 检查复访时的缓存命中，并确认不存在的资源返回 404 且没有长期缓存。

## 内容与资源位置

| 文件或目录                                        | 用途                                 |
| ------------------------------------------------- | ------------------------------------ |
| [index.html](../index.html)                       | 个人介绍、作品入口和搜索及分享元信息 |
| [404.html](../404.html)                           | 未知路径的错误页和返回首页入口       |
| [src/styles.css](../src/styles.css)               | 页面布局、视觉样式与主题适配         |
| [src/main.ts](../src/main.ts)                     | 主题偏好、动画开关和场景加载         |
| [src/scene/](../src/scene/)                       | 天空、云海、飞屋、光照和旋转交互     |
| [src/scene/projects/](../src/scene/projects/)     | 作品区的立体模型和动画               |
| [public/theme.js](../public/theme.js)             | 首次绘制前恢复已保存的主题偏好       |
| [public/icons/](../public/icons/)                 | 界面 SVG 图标集合与 favicon          |
| [public/illustrations/](../public/illustrations/) | 云纹理、背景插画和作品静态封面       |
| [public/materials/](../public/materials/)         | 飞屋与作品模型的底色和法线贴图       |
| [public/fonts/](../public/fonts/)                 | 本地字体和许可                       |
| [public/](../public/)                             | 分享图片、搜索引擎文件和响应头配置   |
| [vite.config.ts](../vite.config.ts)               | Vite 构建配置                        |
| [wrangler.jsonc](../wrangler.jsonc)               | Worker、静态资源和生产域名配置       |

新增作品时，在 `index.html` 中维护名称、说明和真实链接。作品链接中的 `img` 提供与模型构图一致的透明静态封面，`data-model` 对应到[作品模型](../src/scene/projects/index.ts)。场景加载期间、关闭 JavaScript 或 WebGL 不可用时，页面显示静态封面。

修改飞屋或作品模型后，同步更新 `public/illustrations/` 下对应的透明静态封面。飞屋的日间和夜间封面分别是 `house.webp` 和 `house-night.webp`。

天空画布固定在视口中，飞屋和作品共用随正文滚动的模型画布。修改渲染时，检查快速往返滚动、屋底跨过屏幕上缘、视口高度变化和直接跳到作品区时的画面。模型重新进入视口时，封面应保留到对应模型绘制完成，切换时不应出现空白或重影。慢加载和上下文恢复后链接位置应保持不变。

检查云层的绘制范围时，分别测试设备像素比为小数和窗口高于正文的情况。暂停动画后分别恢复两个 WebGL 上下文，确认首帧能同时看到天空和模型。调试时还要查看 Firefox 原生控制台，因为 WebDriver BiDi 的 `log.entryAdded` 可能收不到浏览器发出的 WebGL 警告。

修改场景加载或模型渲染逻辑后，在脚本下载和建模期间分别模拟 WebGL 上下文丢失。此时应保留静态封面并收起加载提示。两层画布都恢复后，飞屋应按当前主题和动画偏好显示。若设备支持浮点颜色缓冲，检查恢复后飞屋和作品的多重采样数是否符合 `RGBA16F` 的支持范围，尤其要覆盖不支持该格式多重采样的情况。

在 Firefox 中等飞屋可以旋转，再用 `location.reload()` 普通刷新。检查加载期间封面是否保留、首帧后云海和飞屋是否可见，以及旋转是否恢复。强制刷新可能跳过按钮状态恢复，漏掉这一问题。

以强制颜色模式打开首页时，不应加载场景脚本和纹理。退出该模式后，检查场景能否按当前主题和动画偏好显示。在窄屏上用 Tab 键离开外观菜单时，确认菜单已收起且下一项焦点可见。

云海使用[自制积云图集](../public/illustrations/cumulus.webp)。图集由三维密度场离线生成，按 2×2 排列。更换时保持云顶朝上、四周透明，并遵循[云层着色器](../src/scene/clouds.ts)的通道约定。RGB 存放光照数据，不能按普通彩色图片调色。

云海的[日间封面](../public/illustrations/sky.webp)和[夜间封面](../public/illustrations/sky-night.webp)取自关闭动画时的天空画布。截取时隐藏日月，保持云线居中，方便不同宽高比的窗口裁切。分享图 `public/og-image.jpg` 是单独保存的首页场景截图。

修改云海或飞屋后，检查滚动时的前后景、昼夜切换、触控和键盘旋转、暂停及恢复。拖动中切入强制颜色模式或丢失 WebGL 上下文时，旧手势应终止。恢复显示后，检查飞屋能否重新拖动。飞屋获得焦点时，单按 Home 应回正飞屋，Ctrl+Home 应保留浏览器的回顶行为。

场景使用的[木材](https://polyhaven.com/a/rough_wood)、[墙面](https://polyhaven.com/a/plaster_stone_wall_01)、[岩石](https://polyhaven.com/a/rock_face_03)和[草地](https://polyhaven.com/a/leafy_grass)贴图来自 Poly Haven，采用 [CC0](https://polyhaven.com/license)。更换时成对更新底色图与同名的 `-normal.webp` 法线图，并在[材质配置](../src/scene/surface.ts)中核对亮度和凹凸强度。
