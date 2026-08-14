# DeepSeek Harness Desktop Shell

一个与 DeepSeek Harness 上游仓库解耦的 Electron 桌面壳。项目只依赖公开发布的 `@deepseek-ai/dsh` 和 `@deepseek-ai/dsh-web-frontend`，不复制、不修改 Harness 源码。

## 工作方式

1. Electron 主进程用自身可执行文件启动 dsh CLI，并设置 `ELECTRON_RUN_AS_NODE=1`。
2. CLI 参数为 `web --host 127.0.0.1 --port 0`，只监听本机并自动选择空闲端口。
3. `HostSupervisor` 从输出中解析 readiness URL，随后创建受限 `BrowserWindow`。
4. 窗口禁用 Node 集成、启用隔离与 sandbox，拒绝权限请求和跨源导航；外部 HTTPS 链接交给系统浏览器。
5. macOS 关闭窗口时隐藏到托盘；退出时先发 `SIGTERM`，5 秒后仍未退出则 `SIGKILL`。

## 开发

需要 macOS Apple Silicon、Node.js 22+ 与 npm。

```bash
npm install
npm run dev
```

若官方包尚未在当前 npm registry 发布，`npm install` 会明确报 404；这不影响桌面壳代码独立维护，但必须先配置能访问这些公开包的 registry。

## 检查与打包

```bash
npm run check
npm run pack:mac   # 生成未安装的 arm64 .app 目录
npm run dist:mac   # 生成 arm64 DMG 和 ZIP
```

`runtime:stage` 会创建一个临时、最小化的 package，并执行 `npm install --omit=dev`。由此得到 dsh、Web 前端和完整 production dependency closure；electron-builder 将它作为 `Resources/runtime` 打入安装包，避免把可执行 CLI 留在 ASAR 内。用户无需另装 Node.js。

## 升级 Harness

`package.json` 中两个官方包使用独立、精确的版本声明。升级时同时验证并提交 `package-lock.json`：

```bash
npm install --save-exact @deepseek-ai/dsh@<version> @deepseek-ai/dsh-web-frontend@<version>
npm run check
npm run pack:mac
```

CLI 路径并未硬编码：启动时读取 `@deepseek-ai/dsh/package.json` 的 `bin` 字段，因此常规目录变化不会破坏桌面端。若上游更改命令名、readiness 文本或 Web 参数，集中调整 `src/host-supervisor.ts` 即可。

## 发布说明

当前配置优先生成 Apple Silicon (`arm64`) 包。正式分发前应补充应用图标、Apple Developer ID 签名和 notarization 凭据；本地开发包不要求这些配置。
