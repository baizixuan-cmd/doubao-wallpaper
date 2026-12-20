# 参与开发

运行环境为 Windows 和 Node.js 22.4 以上，推荐 Node.js 24。运行时没有 npm 依赖。main.mjs 管理客户端连接和设置，library.mjs 处理媒体库和本地服务，panel.js 负责页面显示与清理。

## 提交前验证

在仓库根目录运行以下命令。前两项不需要真实账号或豆包。浏览器测试依赖默认安装位置的 Chrome 和装有 Pillow 的 Python，并可能读取本机已安装的创意工坊壁纸。打包脚本仅使用 Python 标准库。

```powershell
node --check main.mjs
node --test tests/library.test.mjs
node test.mjs
python scripts/package.py
```

涉及界面改动时，用自有素材检查浅色和深色界面、不同窗口比例、完整显示和裁切、侧栏收起与展开、停止主题后恢复原界面。提交说明中列出已验证的版本、步骤及未覆盖项。

## 发布检查

1. 对齐 README.md、RELEASE.md、scripts/package.py、scripts/windows.py 与 windows/Wallpaper.cs 中的版本号及安装目录，检查工作流结果。打包脚本使用固定文件清单，新文件需显式添加。
2. 在空目录解压 dist 中的 ZIP，先执行 `.\启动豆包主题.cmd --check`，再单独验证真实启动和退出。自动化测试不启动豆包。
3. 同时发布安装 EXE、源码 ZIP 和各自的 .sha256 文件。使用 Get-FileHash 核对下载件。GitHub 自动生成的源码存档与手工打包件哈希不同。

## 隐私和问题反馈

普通问题请使用故障模板。保留最小复现步骤，删除账户信息、聊天内容、调试端口和本地路径。涉及敏感信息的问题请先联系仓库维护者，避免公开发布细节。不要提交壁纸库、日志、配置或浏览器测试目录。

## 构建 Windows 安装版

在 Windows x64 上执行 `python scripts/package.py --release` 可一次生成安装包、源码 ZIP 并核对两份 SHA-256。仅构建安装版时运行 `python scripts/windows.py`。脚本使用系统 .NET Framework 编译器，获取并核对 Node.js 24.21.0 x64 和许可文件，然后生成 dist 下的安装包与 SHA-256。构建结束会在临时目录验证模拟快捷方式的备份、替换、还原和内置运行时。此测试不会启动豆包，也不更改实际桌面。发布前仍需在干净的 Windows 测试用户下验收真实入口、退出与恢复，并标明签名状态。


## 启动兼容性回归

- 分别从已配置的桌面和开始菜单入口冷启动。两次之间从托盘退出，等待 Wallpaper.exe 结束。确认真实窗口可选图、恢复官方外观和记住偏好。
- 先启动普通豆包，再点击主题入口，确认不会强制结束已有会话。验证从托盘退出后可恢复主题启动。
- 再次运行安装包还原，确认原快捷方式可以启动普通客户端。不要在用户正在使用的会话上进行破坏性测试。
