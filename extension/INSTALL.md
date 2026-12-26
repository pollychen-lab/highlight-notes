# Install Highlight Notes · 安装划线笔记

[English](#english) · [中文](#中文)

## English

You received a zip file whose name starts with `highlight-notes`, such as `highlight-notes-0.5.0-screenshot-notes.zip`. Installing takes about a minute and needs Chrome 116 or later (Edge and other Chromium browsers work the same way).

1. Unzip the file. You get a folder named `highlight-notes` with `manifest.json` directly inside it. Keep this folder somewhere permanent, such as Documents: Chrome loads the extension from it every time, so moving or deleting it removes the extension.
2. In Chrome's address bar, open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `highlight-notes` folder.
5. Click the puzzle-piece icon in the toolbar and pin **Highlight Notes**.
6. Refresh any pages that were already open.

**Language.** The extension shows English or Chinese to match Chrome's display language. To pick one yourself: click the extension icon → **More** → **Settings** → *Language* → **English** or **中文**.

**Updating to a new version.** Replace the files in the same folder with the new ones, then click the reload ↻ button on the extension's card at `chrome://extensions`. Your notes are kept. Do not remove the extension to update it: removing it deletes your notes. [CHANGELOG.md](https://github.com/pollychen-lab/highlight-notes/blob/main/CHANGELOG.md) lists what each version changed.

**Good to know.** Notes are stored only in your own browser, so export a backup (side panel → More → Export backup) before removing the extension.

## 中文

你收到的是一个以 `highlight-notes` 开头的压缩包，例如 `highlight-notes-0.5.0-screenshot-notes.zip`。安装大约一分钟，需要 Chrome 116 或更新版本（Edge 等 Chromium 浏览器步骤一样）。

1. 解压，得到一个名为 `highlight-notes` 的文件夹，里面直接有 `manifest.json`。把这个文件夹放在一个固定的位置，例如「文稿」：Chrome 每次都从这里加载插件，移动或删除它，插件就没了。
2. 在 Chrome 地址栏打开 `chrome://extensions`。
3. 打开右上角的「开发者模式」。
4. 点「加载已解压的扩展程序」，选中 `highlight-notes` 文件夹。
5. 点工具栏上的拼图图标，把「划线笔记」固定到工具栏。
6. 已经打开的网页刷新一次。

**语言**：插件会跟随 Chrome 的界面语言显示中文或英文。想自己选：点插件图标 → 「更多」 → 「设置」 → 「语言 Language」 → 选「中文」或「English」。

**升级到新版本**：用新文件替换同一个文件夹里的旧文件，然后在 `chrome://extensions` 里点插件卡片上的刷新按钮 ↻。已有的笔记会保留。不要先移除插件再装新版，移除会删掉全部笔记。每个版本改了什么见 [CHANGELOG.md](https://github.com/pollychen-lab/highlight-notes/blob/main/CHANGELOG.md)。

**需要知道的**：笔记只存在你自己的浏览器里，卸载前请先导出备份（侧边栏 → 更多 → 导出备份）。
