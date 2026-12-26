# Changelog · 更新记录

[English](#english) · [中文](#中文)

---

## English

Newest first. Version 0.2.1 is the one submitted to the Chrome Web Store.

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

最新的在最上面。0.2.1 是提交到 Chrome 应用商店的版本。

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
