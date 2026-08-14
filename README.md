# Harness Dock

**把 Harness 安稳地停靠在桌面。**

Harness Dock 是 DeepSeek Harness 的独立社区桌面启动器。它与上游仓库解耦，只依赖公开发布的 `@deepseek-ai/dsh` 和 `@deepseek-ai/dsh-web-frontend`，不复制、不修改 Harness 源码。

> Harness Dock 与 DeepSeek 无隶属关系，也未获得其官方认可。DeepSeek 与相关名称归各自权利人所有。

## 名称与视觉

“Harness”说明它承载的是 Harness 运行时；“Dock”同时表达桌面入口、进程停靠和本地服务托管。图标由三个互联节点进入底部 Dock 组成，代表插件、Agent 与工具被统一编排后安全地落在本机。深海蓝保留技术产品的沉静感，电光青和少量紫色用于强调连接与运行状态。

## 工作方式

1. Electron 主进程用自身可执行文件启动 dsh CLI，并设置 `ELECTRON_RUN_AS_NODE=1`。
2. CLI 参数为 `web --host 127.0.0.1 --port 0`，只监听本机并自动选择空闲端口。
3. `HostSupervisor` 从输出中解析 readiness URL，随后创建受限 `BrowserWindow`。
4. 窗口禁用 Node 集成、启用隔离与 sandbox，拒绝权限请求和跨源导航；外部 HTTPS 链接交给系统浏览器。
5. macOS 关闭窗口时隐藏到托盘；退出时会先请求 Host 退出，5 秒后仍未结束则强制终止。Windows 使用对应的进程终止语义。

## 开发

需要 Node.js 22+ 与 npm。开发模式支持 macOS、Windows 和 Linux。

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
npm run pack:win   # 生成未安装的 Windows x64 目录
npm run dist:win   # 生成 Windows x64 NSIS 安装包和 ZIP
npm run pack:linux # 生成未安装的 Linux x64 目录
npm run dist:linux # 生成 Linux x64 AppImage 和 tar.gz
```

`runtime:stage` 会创建一个临时、最小化的 package，并执行 `npm install --omit=dev`。由此得到 dsh、Web 前端和完整 production dependency closure；electron-builder 将它作为 `Resources/runtime` 打入安装包，避免把可执行 CLI 留在 ASAR 内。用户无需另装 Node.js。

安装包应在对应操作系统上原生构建，以确保平台相关的生产依赖正确安装。仓库内的 GitHub Actions 工作流会并行使用 Windows x64、macOS ARM64 和 Linux x64 runner；支持手动触发，也会在推送 `v*` 标签时自动构建并上传三平台产物。

## 升级 Harness

`package.json` 中两个官方包使用独立、精确的版本声明。升级时同时验证并提交 `package-lock.json`：

```bash
npm install --save-exact @deepseek-ai/dsh@<version> @deepseek-ai/dsh-web-frontend@<version>
npm run check
npm run pack:mac
```

CLI 路径并未硬编码：启动时读取 `@deepseek-ai/dsh/package.json` 的 `bin` 字段，因此常规目录变化不会破坏桌面端。若上游更改命令名、readiness 文本或 Web 参数，集中调整 `src/host-supervisor.ts` 即可。

## 发布说明

当前配置支持 macOS Apple Silicon (`arm64`)、Windows x64 和 Linux x64。正式分发前应补充平台图标和签名：macOS 需要 Developer ID 与 notarization，Windows 建议配置代码签名证书。未签名的本地测试包仍可生成，但系统可能显示安全提醒。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。DeepSeek Harness 及其依赖仍分别适用其各自的许可证。
