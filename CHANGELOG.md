# Changelog · 更新记录

[English](#english) · [中文](#中文)

---

## English

Newest first. Version 0.5.0 is the one in the Chrome Web Store.

### 0.7.0 (2026-12-31): read aloud
- **Read aloud:** select text and press 🔊 on the selection toolbar, or choose Read aloud in the right-click menu. In the side panel, 🔊 on a note reads the marked text and then your note. Press ⏹ or Esc to stop.
- English is read with an English voice and Chinese with a Chinese voice, chosen automatically from each piece of text.
- **Your computer's own voices by default,** so it works offline and the text stays on your computer. If the computer has no voice for a language, the extension says so instead of reading.
- **Online voices, if you want them:** Settings → Read aloud → *Also allow online voices* adds Chrome's online voices (Google's) to the voice lists. They sound more natural and need the internet, and the text being read is sent to Google to turn it into speech. Off by default; Automatic still prefers this computer's voices. If an online voice stops working, the rest is read with this computer's voice.
- Long text is read sentence by sentence, so it doesn't stop part way.
- **Settings → Read aloud:** turn the buttons off, set the speed (0.5× to 2×), pick the English and Chinese voices, and try them. Nothing is read until you press 🔊.
- No new permissions.
- Fixed: saving the Settings page no longer resets the export style chosen on the export page.

### 0.6.0 (2026-12-28): export PDF and slides
- **Export PDF:** More → Export PDF… opens a preview of the notes the side panel is showing. Save as PDF opens Chrome's print window, where you choose “Save as PDF”. Notes are grouped by page with a link to each source; screenshots are included, and long ones are split so they fit on the pages.
- **Export slides (PPT):** More → Export slides (PPT)… makes a 16:9 PowerPoint file on your computer: a title slide, one slide per highlight or drawing with its note, tags and a link to the source, and one slide per screenshot (long screenshots are split across up to 10 slides). It opens in PowerPoint and Keynote and can be uploaded to Google Slides.
- **Three styles** shared by PDF and slides: Plain (white), Paper (warm paper) and Dark. The style you pick is remembered.
- Exports use only what the side panel shows (this page, or All with your search and filters). No AI, no internet and no new permissions.

### 0.5.0 (2026-12-26): screenshots as notes
- **Save as note:** a new button on the screenshot toolbar and in the screenshot editor saves the picture, with your marks, as a note. Saving again from the editor updates the same note.
- **Side panel:** screenshot notes show a thumbnail, have their own filter and group, and take a comment and tags like any other note. Click the thumbnail or 🔍 to open the full picture in the editor, where you can keep marking it up.
- **Copy image:** copy a screenshot to the clipboard from the editor or the side panel.
- **Go to original** opens the page and scrolls to where the screenshot was taken.
- **Export:** Markdown export becomes a zip with the pictures in an `images` folder when the export includes screenshots. JSON backups include the pictures, and importing restores them.
- Very long screenshots are scaled down to at most 16,000 px on a side so they fit in storage.

### 0.4.4 (2026-12-25)
- The Screenshot button moved out of the More menu to sit next to Pen in the side panel.

### 0.4.3 (2026-12-25)
- Scrolling capture: fixed a seam where rows went missing or half rows were joined when a page painted slowly after a big scroll.

### 0.4.2 (2026-12-25)
- Scrolling capture: content is placed by its position on the page, so scrolling up adds it at the top instead of the bottom, and scrolling back and forth no longer repeats it.

### 0.4.1 (2026-12-25)
- Scrolling capture: stopped repeating content on pages with similar-looking rows, such as chat pages.

### 0.4.0 (2026-12-25)
- Mark up the screenshot right on the page, without opening a separate editor.
- Marks (arrows, boxes, text and more) can be moved after you draw them.
- Scrolling capture works with the side panel open and inside scrolling panes.

### 0.3.0 (2026-12-25)
- Choose an area first, then take a still or scrolling capture.
- Scrolling capture shows a live preview while you scroll.
- Undo and delete any mark.

### Changes after 0.2.1 (2026-12-24 to 12-25, version number unchanged)
- First screenshot capture and annotation tools.
- AI organising can use OpenAI as well as Anthropic.

### 0.2.1 (2026-12-23)
- A circle no longer drifts away from its text after "Go to original" on pages that scroll inside a pane.
- Text inside embedded frames, such as code blocks in a preview, is now recognised when you circle it.

### 0.2.0 (2026-12-23)
- English interface added. The language follows Chrome, or can be chosen in Settings.
- Install guide for sharing the extension with others.

### 0.1.1 (2026-12-23)
- Highlighted text stays readable when you hover over it.
- The cursor turns into a pen while the pen is on.

### 0.1.0 (2026-12-23)
- First version: highlighter in four colours, pen for circling and underlining, a note on any mark, automatic tags, side panel with grouping and search, reminders on related pages, Markdown and JSON export, and optional AI tags with your own API key.

---

## 中文

最新的在最上面。0.5.0 是 Chrome 应用商店里的版本。

### 0.7.0（2026-12-31）：朗读
- **朗读**：选中文字后点工具条上的 🔊，或在右键菜单里选「朗读选中的文字」。在侧边栏里，笔记上的 🔊 会先读划线的原文，再读你的笔记。点 ⏹ 或按 Esc 停止。
- 英文用英文声音读，中文用中文声音读，按每段文字自动选择。
- **默认用电脑自带的声音**，不联网也能读，文字不会离开你的电脑。电脑上没有某种语言的声音时，会提示你，而不是去读。
- **想用在线声音也可以**：在「设置 → 朗读」里勾选「也允许在线声音」，声音列表里就会加上 Chrome 的在线声音（Google 的）。在线声音更自然，需要联网，朗读的文字会发给 Google 来合成语音。默认关闭；选「自动」时仍优先用电脑自带的声音。在线声音用不了时，剩下的会改用电脑自带的声音读。
- 长文字按句子分段朗读，不会读到一半停下。
- **设置 → 朗读**：可以关掉朗读按钮，调语速（0.5 到 2 倍），选英文和中文声音并试听。只有点 🔊 时才会读。
- 没有新增权限。
- 修复：在设置页点保存，不会再把导出页选的样式重置。

### 0.6.0（2026-12-28）：导出 PDF 和幻灯片
- **导出 PDF：**「更多 → 导出 PDF…」打开预览，内容是侧边栏当前显示的笔记。点「另存为 PDF」会打开 Chrome 的打印窗口，在那里选「另存为 PDF」。笔记按网页分组，带原网页链接；截图也会导出，长截图会切开排进各页。
- **导出 PPT 幻灯片：**「更多 → 导出 PPT 幻灯片…」在本机生成 16:9 的 PowerPoint 文件：第一页是标题，每条划线或手绘圈注一页（带笔记、标签和原网页链接），每张截图一页（长截图最多分成 10 页）。可以用 PowerPoint、Keynote 打开，也能上传到 Google 幻灯片。
- **三种样式**，PDF 和幻灯片共用：简洁（白底）、纸张（米色）、深色。选过的样式会记住。
- 只导出侧边栏当前显示的笔记（本页，或「全部」加上搜索和筛选）。不用 AI，不联网，也没有新增权限。

### 0.5.0（2026-12-26）：截图可以存为笔记
- **存为笔记**：截图工具条和截图编辑页新增按钮，把截图连同标注存为一条笔记。在编辑页再存一次，会更新同一条笔记。
- **侧边栏**：截图笔记显示缩略图，有单独的筛选和分组，也能像其他笔记一样加批注和标签。点缩略图或 🔍 会在编辑页打开大图，可以接着标注。
- **复制图片**：在编辑页或侧边栏把截图复制到剪贴板。
- **回到原文**：打开原网页并滚动到截图的位置。
- **导出**：导出内容里有截图时，Markdown 导出会变成压缩包，图片放在 `images` 文件夹里。JSON 备份包含图片，导入时会恢复。
- 特别长的截图会按比例缩小到每边不超过 16000 像素，避免占满存储空间。

### 0.4.4（2026-12-25）
- 「截图」按钮从「更多」菜单移到侧边栏里「画笔」旁边。

### 0.4.3（2026-12-25）
- 滚动截图：修好了网页在大幅滚动后加载较慢时出现的接缝（缺几行、半行拼在一起）。

### 0.4.2（2026-12-25）
- 滚动截图：按内容在网页上的位置拼接，往上滚时新内容加在顶部而不是底部，来回滚动也不会重复。

### 0.4.1（2026-12-25）
- 滚动截图：在聊天页这类行与行很像的网页上不再重复截到同一段内容。

### 0.4.0（2026-12-25）
- 直接在网页上标注截图，不用另开编辑页。
- 画好的标注（箭头、方框、文字等）可以再移动。
- 打开侧边栏时、以及在网页内部的滚动区域里，也能滚动截图。

### 0.3.0（2026-12-25）
- 先选区域，再选普通截图或滚动截图。
- 滚动截图时有实时预览。
- 任何标注都能撤销和删除。

### 0.2.1 之后的改动（2026-12-24 到 12-25，版本号没变）
- 第一版截图和标注工具。
- AI 整理除了 Anthropic，也可以用 OpenAI。

### 0.2.1（2026-12-23）
- 在网页内部有滚动区域的页面上点「回到原文」后，圈注不再偏离文字。
- 圈住嵌入框里的文字（例如预览里的代码块）时能识别出文字了。

### 0.2.0（2026-12-23）
- 加入英文界面。语言跟随 Chrome，也可以在设置里选。
- 加入安装说明，方便分享给别人用。

### 0.1.1（2026-12-23）
- 鼠标移到高亮上时文字仍然看得清。
- 打开画笔时鼠标变成笔的形状。

### 0.1.0（2026-12-23）
- 第一版：四色荧光笔、圈注和划线的画笔、每条标记都能写笔记、自动标签、侧边栏分组和搜索、打开相关网页时提醒、Markdown 和 JSON 导出，以及用自己的 API Key 开启的可选 AI 标签。
