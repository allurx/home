# Home

Allurx 的个人主页与作品入口：[allurx.io](https://allurx.io)。

页面使用 HTML、CSS 和 TypeScript，由 [Vite](https://vite.dev/guide/) 构建为静态文件，通过 [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) 托管。支持 WebGL 2 时可以转动气球飞屋。关闭 JavaScript 后仍可阅读介绍和访问作品。

## 本地预览

使用 [.node-version](.node-version) 指定的 Node.js 版本及其自带的 npm：

```sh
npm ci
npm run dev
```

打开终端输出的本地地址。修改页面内容和样式后，开发服务器会更新预览。`dev` 会监听所有网络接口，方便在手机上预览。请仅在可信网络中使用，或改用 `npm exec -- vite --host 127.0.0.1` 限制为本机访问。

## 文档

- [开发与内容维护](docs/development.md)：检查、构建产物预览、页面内容和资源位置。
- [部署](docs/deployment.md)：首次发布准备、GitHub Actions 自动部署和本地手动部署。

## 许可证

项目自有代码采用 [Apache License 2.0](LICENSE.txt)。[Fredoka 字体](public/fonts/OFL.txt) 和其他第三方资源保留各自的授权条件。复用云纹理前请查看[来源与许可说明](public/illustrations/cloud.txt)。构建产物中的 `THIRD-PARTY-LICENSES.txt` 收录随页面分发的第三方脚本许可。
