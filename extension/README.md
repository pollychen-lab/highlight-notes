# Highlight Notes · 划线笔记

[English](#english) · [中文](#中文)

---

## English

Read the web the way you read on paper: highlight text in four colours, or turn on the pen and circle or underline it, and add a thought to any of them. Notes are tagged automatically and can be grouped by site, tag, colour meaning or date. Highlights come back when you revisit a page, and you get a reminder when you open a page related to something you noted before.

### Install

See [INSTALL.md](INSTALL.md). In short: unzip, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, pick the folder. Needs Chrome 116 or later.

### Language

The extension follows Chrome's display language: Chinese if Chrome is in any Chinese, English otherwise. To choose yourself, open **Settings** (side panel → More → Settings) and pick **Automatic / English / 中文** under *Language*. The change applies at once in the side panel, the settings page, the right-click menu and on open pages. The extension's name and shortcut names in Chrome's own pages always follow Chrome's display language.

### How to use

| To do this | Do this |
| --- | --- |
| Highlight | Select text → click a colour on the toolbar; or press `Alt+Shift+H`; or right-click → *Highlight Notes* |
| Highlight with a note | Select text → click **✎ Note** |
| Edit, recolour, delete | Click a highlight on the page (inside a link, hold Alt and click) |
| Circle or underline with the pen | Press `Alt+Shift+D`, click ✍️ on the toolbar, or **✍️ Pen** at the bottom of the side panel. Circle text or draw a line under it; it saves when you let go and picks up the text you marked. Esc to exit |
| See all notes | Click the extension icon to open the side panel. *This page* or *All* |
| Find a note | Search at the top of the side panel; click a tag or colour to filter |
| Go back to the source | Click the note's title or ↗; the page opens and scrolls to the spot |
| Reuse | ⧉ copies a note as a Markdown quote; **Copy Markdown** copies the list; **More** exports Markdown, PDF or slides (PPT), or a JSON backup, and imports a backup. When screenshots are included, the Markdown export is a zip with the notes file and an `images` folder, and the JSON backup includes the images |
| PDF and slides | **More → Export PDF…** or **Export slides (PPT)…** opens a preview of the notes the side panel is showing (this page, or All with your search and filters). Pick a style: Plain, Paper or Dark. **Save as PDF** opens Chrome's print window; choose “Save as PDF” there. **Download PPT** saves a 16:9 .pptx made on your computer: a title slide, one slide per highlight with its note, tags and source, and one slide per screenshot (long screenshots are split across a few slides). It opens in PowerPoint and Keynote and can be uploaded to Google Slides. No AI and no internet are used |
| Read aloud | Select text and press **🔊** on the toolbar, or right-click → **Read aloud**. In the side panel, 🔊 on a note reads the marked text and then your note. Press ⏹ or Esc to stop. English and Chinese each get a voice for their language. Your computer's own voices are used by default, so it works offline and the text stays on your computer. **Settings → Read aloud** turns the buttons off, sets the speed and voices, and can also allow online voices (Google's, in Chrome), which sound more natural but send the text being read to Google |
| Screenshot | The **📷 Screenshot** button next to Pen lets you choose an area of the page, or scroll to stitch a long screenshot. Add arrows, text, mosaic, rectangles, ellipses or brush strokes right on the page, then copy, save a PNG, or **Save as note** |
| Screenshot notes | A saved screenshot keeps the page title, link and time, and shows as a thumbnail in the side panel (also under **This page**). Add a comment or tags with ✎; click the thumbnail to see the full image, copy it, save it or keep annotating |

Default colour meanings: yellow = key point, green = agree / idea, blue = concept / fact, pink = question / to check. Change them in Settings.

### Automatic organising

- **No API needed.** Keywords are pulled from your highlights and notes with the browser's own word segmentation (works for Chinese and English) and used as tags.
- **Your own rules.** In Settings, a line such as `React, Vue, frontend => frontend` adds a tag whenever a keyword matches.
- **Related notes.** When you open a page, its title, headings and text are compared with your older notes; related ones appear in the corner and in the side panel.
- **Optional AI.** Turn it on in Settings, choose Anthropic or OpenAI, and enter your own API key for that provider. AI adds topic tags and a one-line summary (click ✨, or automatically after each save). Off by default. When on, the highlighted or circled text, your note, existing tags, page title and URL are sent to the selected provider and billed to your account. Provider keys are stored separately in this browser. Tags come back in the language of the note.

To set it up, open **Settings** from the side panel, turn on **AI organising**, choose a provider, enter that provider's API key, and click **Test key**. Click **Save settings** to keep the choice. Keys for Anthropic and OpenAI are stored separately in this browser. API usage may incur charges from the provider. Leave **Each time I save a note** off to organise notes only when you click ✨.

### Privacy

All notes stay in Chrome on this computer (`chrome.storage.local`). Screenshot capture and editing happen locally; screenshots saved as notes are stored in the same place, and files are saved only when you choose **Save PNG** or export Markdown, PDF or PPT. Read aloud uses the voices installed on your computer, unless you allow online voices in Settings. No server, no account, no analytics. Nothing goes online unless you turn on AI organising or online voices. Removing the extension deletes the notes, so export a backup first.

### Known limits

- On pages that change a lot (infinite feeds), a highlight may not find its place again; the note itself stays and the side panel says so.
- Pen marks are placed by the text they circle; a big layout change can shift them.
- PDF viewer, content inside iframes and `chrome://` pages aren't supported.
- Notes don't sync between computers.
- Full-page screenshots are stitched from scroll captures; pages with changing content or sticky elements may show seams or repeated elements.

---

## 中文

像在纸上用笔一样读网页：选中文字用四种颜色高亮，或者打开画笔直接圈、直接划线，每条都能写一句想法。笔记会自动打标签，可以按网站、标签、颜色含义或日期整理。再次打开同一个网页时高亮会自动回来，打开相关网页时会提醒你以前记过什么。

### 安装

见 [INSTALL.md](INSTALL.md)。简单说：解压，打开 `chrome://extensions`，打开「开发者模式」，点「加载已解压的扩展程序」，选中文件夹。需要 Chrome 116 或更新版本。

### 语言

插件跟随 Chrome 的界面语言：Chrome 是中文就显示中文，其他语言显示英文。想自己选，打开「设置」（侧边栏 → 更多 → 设置），在「语言 Language」里选 自动 / English / 中文。切换后侧边栏、设置页、右键菜单和已打开的网页会马上换过来。Chrome 自己的扩展程序页面里显示的插件名称和快捷键名称，始终跟随 Chrome 的界面语言。

### 怎么用

| 想做的事 | 操作 |
| --- | --- |
| 高亮 | 选中文字 → 点工具条上的颜色；或按 `Alt+Shift+H`；或右键菜单「划线笔记」 |
| 高亮并写笔记 | 选中文字 → 点「✎ 笔记」 |
| 编辑 / 换颜色 / 删除 | 点页面上的高亮（链接里的高亮按住 Alt 再点） |
| 用笔圈、划线 | 按 `Alt+Shift+D`，或点工具条上的 ✍️，或侧边栏底部「✍️ 画笔」。圈住文字或在下面划线，松手就保存，并自动识别被圈住的文字。Esc 退出 |
| 看所有笔记 | 点工具栏上的插件图标打开侧边栏。「本页」或「全部」 |
| 找笔记 | 侧边栏顶部搜索，点标签或颜色筛选 |
| 回到原文 | 点笔记的标题或 ↗，会打开网页并滚动到那一处 |
| 再次使用 | ⧉ 复制为 Markdown 引用；「复制 Markdown」复制当前列表；「更多」里可以导出 Markdown、PDF、PPT 幻灯片，导出 / 导入 JSON 备份。有截图时，导出 Markdown 是一个压缩包（笔记 .md 加 images 文件夹），JSON 备份也带上图片 |
| PDF 和幻灯片 | 「更多 → 导出 PDF…」或「导出 PPT 幻灯片…」会打开预览，内容是侧边栏当前显示的笔记（本页，或「全部」加上搜索和筛选）。可选三种样式：简洁、纸张、深色。「另存为 PDF」会打开 Chrome 的打印窗口，在那里选「另存为 PDF」。「下载 PPT」在本机生成 16:9 的 .pptx：第一页是标题，每条划线一页（带笔记、标签和来源），每张截图一页（长截图会分成几页）。可以用 PowerPoint、Keynote 打开，也能上传到 Google 幻灯片。不用 AI，也不联网 |
| 朗读 | 选中文字后点工具条上的 **🔊**，或右键 →「朗读选中的文字」。在侧边栏里，笔记上的 🔊 会先读划线的原文，再读你的笔记。点 ⏹ 或按 Esc 停止。英文和中文各用对应语言的声音。默认用电脑自带的声音，不联网也能读，文字不会离开电脑。「设置 → 朗读」可以关掉按钮，调语速和声音，也可以允许在线声音（Chrome 里是 Google 的），声音更自然，但朗读的文字会发给 Google |
| 截图 | 点画笔旁边的「📷 截图」，框选网页上的一块区域，也可以滚动拼成长截图。直接在网页上加箭头、文字、马赛克、矩形、椭圆或画笔标记，再复制、保存为 PNG，或「存为笔记」 |
| 截图笔记 | 存下的截图带着网页标题、链接和时间，在侧边栏显示缩略图（「本页」里也能看到）。点 ✎ 加批注和标签；点缩略图看大图，可以复制、保存或继续标注 |

颜色默认含义：黄 = 重点，绿 = 认同 / 想法，蓝 = 概念 / 知识，粉 = 疑问 / 待查。可以在设置里改。

### 自动整理

- **不需要任何 API**：用浏览器自带的分词（中英文都可以）从划线和笔记里提取关键词作为标签。
- **自定义规则**：在设置里写「React, Vue, 前端 => 前端」这样的规则，命中关键词就自动加标签。
- **相关笔记**：打开网页时，插件把网页的标题、小标题和正文和你的旧笔记比对，相关的会在右下角和侧边栏里出现。
- **可选 AI**：在设置里开启，选择 Anthropic 或 OpenAI，并填入对应服务商的 API Key。AI 会补充主题标签和一句话摘要（点 ✨，或每次保存后自动）。默认关闭；开启后被整理的划线或圈注文字、你的笔记、已有标签、网页标题和网址会发送给所选服务商，费用由你的账户承担。各服务商的 Key 分开保存在本机浏览器。标签用笔记本身的语言。

设置方法：在侧边栏打开「设置」，开启「AI 整理」，选择服务商，填入对应的 API Key，然后点「测试 Key」。点「保存设置」保存选择。Anthropic 和 OpenAI 的 Key 分开保存在本机浏览器。API 使用可能会产生服务商费用。不勾选「每次保存笔记后自动整理」，就只在你点击 ✨ 时整理。

### 隐私

所有笔记只存在这台电脑的 Chrome 里（`chrome.storage.local`）。截图在本机截取和编辑；存为笔记的截图也存在同一个地方；只有点「保存 PNG」，或导出 Markdown、PDF、PPT 时才会存成文件。朗读默认用电脑自带的声音，除非你在设置里允许在线声音。没有服务器、没有账号、没有统计。只有你主动开启 AI 整理或在线声音时才会联网。卸载插件会同时删除笔记，卸载前请先导出备份。

### 已知限制

- 内容经常变化的网页（例如无限滚动的信息流）里，高亮偶尔会找不到原位置；笔记本身不会丢，侧边栏会提示。
- 画笔圈注按圈住的文字定位，页面排版大幅改变时位置可能有偏差。
- 暂不支持 PDF 阅读器、iframe 内的内容和 `chrome://` 页面。
- 笔记不会在多台电脑之间同步。
- 整页截图由多张滚动截图拼接；内容会变化或含固定悬浮元素的网页可能出现接缝或重复元素。

---

## Files · 文件结构

```
manifest.json            Manifest V3
_locales/en, zh_CN       Extension name, description, shortcut names · 插件名称、简介、快捷键名称
background.js            Right-click menu, shortcuts, badge, AI calls · 右键菜单、快捷键、图标数字、AI 调用
lib/i18n.js              All interface text in English and Chinese · 全部界面文字（中英）
lib/core.js              Keywords, auto tags, related notes, Markdown, storage · 关键词、自动标签、相关笔记、Markdown、存储
lib/shotnote.js          Screenshot notes: thumbnails, stored images, zip export · 截图笔记：缩略图、原图存放、压缩包导出
lib/speech.js            Read aloud: voices, sentence pieces, fallback · 朗读：选声音、按句分段、在线声音出错时换回本机
lib/exportdoc.js         PDF/PPT styles, slide layout, .pptx writer · 导出 PDF / PPT 的样式、幻灯片排版、生成 .pptx
export/                  Export preview page (PDF and PPT) · 导出预览页（PDF 和 PPT）
lib/ai.js                Optional Anthropic and OpenAI calls · 可选的 Anthropic 和 OpenAI 调用
lib/anthropic-sdk.js     Bundled @anthropic-ai/sdk (browser build)
screenshot/               Local screenshot capture and annotation editor · 本地截图和标注编辑器
content/                 Toolbar, highlights, pen, note popover on pages · 网页里的工具条、高亮、画笔、编辑浮层
sidepanel/               Notes side panel · 侧边栏
options/                 Settings · 设置页
icons/                   Icons · 图标
```

To add another language, copy the `en` block in `lib/i18n.js` and a folder under `_locales/`, then add the language to `HN.LANGS` and the Settings menu.
要加别的语言：复制 `lib/i18n.js` 里的 `en` 部分和 `_locales/` 下的一个文件夹，再把新语言加进 `HN.LANGS` 和设置页的选项。
