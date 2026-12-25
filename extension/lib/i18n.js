/* Highlight Notes · i18n (English / 简体中文)
 * Plain script on globalThis.HN, shared by the content script, background, side panel and options page.
 * The language follows the browser's UI language by default ("auto"); users can override it in Settings.
 * Manifest strings (name, description, shortcut names) live in _locales/ and always follow the browser language.
 */
(function (g) {
  'use strict';
  const HN = g.HN || (g.HN = {});

  HN.LANGS = ['en', 'zh_CN'];

  HN.MESSAGES = {
    en: {
      appName: 'Highlight Notes',
      listSep: ', ',
      qOpen: '“',
      qClose: '”',

      // colours
      color_yellow: 'Key point',
      color_green: 'Agree / idea',
      color_blue: 'Concept / fact',
      color_pink: 'Question / to check',
      inkShort: '✍️ Ink',
      inkGroup: '✍️ Drawings',

      // common
      copied: 'Copied',
      saved: 'Saved',
      deleted: 'Deleted',
      done: 'Done',
      undo: 'Undo',
      cancel: 'Cancel',
      save: 'Save',
      delete: 'Delete',
      copyMd: 'Copy Markdown',
      notePlaceholder: 'Write a thought…',
      notePlaceholderKey: 'Write a thought… (Ctrl/⌘+Enter to save)',
      tagsPlaceholder: 'Tags, separated by commas',
      autoLabel: 'Auto:',
      inkNoText: '(Drawing — no text recognised)',
      noTextRecognised: '(No text recognised)',
      unknownError: 'unknown error',

      // content script
      selectTextFirst: 'Select some text first',
      penOn: 'Pen on: circle or underline text. It saves when you let go.',
      penLabel: '✍️ Pen',
      changeColor: 'Change colour',
      penHint: 'Circle text or underline it · Esc to exit',
      undone: 'Undone',
      inkSaved: 'Saved: {0}',
      inkSavedNoText: 'Drawing saved',
      barNoteTitle: 'Highlight and add a note',
      barNote: '✎ Note',
      barCopyTitle: 'Copy as a Markdown quote',
      barCopy: '⧉ Quote',
      barPenTitle: 'Pen',
      noteSaved: 'Note saved',
      relatedCount: '📚 You have {0} related notes',
      relatedCountOne: '📚 You have 1 related note',
      relatedFrom: 'From {0} · Keywords: {1}',
      clickIcon: 'Click the extension icon in the toolbar to see them',

      // markdown
      mdInk: '✍️ Circled: {0}',
      mdInkNoText: '✍️ Drawing (no text recognised)',
      mdTitle: 'My Highlight Notes',
      mdExported: 'Exported {0} · {1} notes',

      // background
      menuHighlight: 'Highlight: {0}',
      menuHighlightNote: 'Highlight and add a note',
      menuPen: 'Turn the pen on / off',
      menuPanel: 'Open the notes panel',
      errNoKey: 'No API key has been set yet',
      errNoNote: 'Note not found',
      errNoteDeleted: 'The note was deleted',
      errRefusal: 'The model declined to process this note',
      errNoResult: 'No usable result ({0})',

      // side panel
      scopePage: 'This page',
      scopeAll: 'All',
      groupBy: 'Group by',
      groupSite: 'By site',
      groupTag: 'By tag',
      groupColor: 'By colour meaning',
      groupDate: 'By date',
      groupNone: 'No grouping',
      searchPlaceholder: 'Search highlights, notes, tags, sites…',
      copyMdTitle: 'Copy the current list as Markdown',
      more: 'More ▾',
      exportMd: 'Export Markdown file',
      exportJson: 'Export backup (JSON)',
      importJson: 'Import backup (JSON)',
      aiAll: 'Let AI organise unprocessed notes',
      settings: 'Settings',
      penBtnTitle: 'Turn on the pen for this page (Alt+Shift+D)',
      localFile: 'Local file',
      noTags: '(No tags)',
      today: 'Today',
      yesterday: 'Yesterday',
      thisWeek: 'This week',
      autoTagTitle: 'Tag generated automatically',
      actGo: 'Go to the original text',
      actEdit: 'Edit note and tags',
      actCopy: 'Copy as Markdown',
      actAi: 'Generate tags and a summary with AI',
      emptyCantNote: 'Notes can’t be taken on this page (for example a browser settings page).<br/>Switch to “All” to see every note.',
      emptyPage: 'No notes on this page yet.<br/>Select text to show the highlight toolbar,<br/>or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> to draw with the pen.',
      unresolved: '{0} highlight(s) weren’t found on the current page, perhaps because the page changed. The notes themselves are still listed below.',
      emptyAll: 'No notes yet. Open a web page and select some text to try it.',
      emptyFilter: 'No notes match.',
      relatedTitle: '📚 Older notes related to this page',
      relatedWhy: 'Shared words: {0}',
      notFoundOnPage: 'This highlight wasn’t found on the page; the content may have changed',
      confirmDelete: 'Delete this note?',
      aiWorking: 'AI is organising…',
      aiDone: 'AI added tags and a summary',
      aiFailed: 'AI organising failed: {0}',
      listEmpty: 'The list is empty',
      exportFile: 'highlight-notes-{0}.md',
      backupFile: 'highlight-notes-backup-{0}.json',
      imported: 'Imported {0} notes',
      importFailed: 'Import failed: the file format isn’t right',
      nothingToOrganise: 'No notes waiting to be organised',
      aiProgress: 'AI organising {0}/{1}…',
      aiStopped: 'AI organising stopped: {0}',
      organised: 'Organised {0} notes',
      penUnavailable: 'The pen can’t be used on this page (try refreshing the page)',

      // options
      optTitle: 'Highlight Notes · Settings',
      optHeading: '✍️ Highlight Notes · Settings',
      optLocal: 'All notes are saved only in this computer’s browser (chrome.storage.local) and are never uploaded anywhere.',
      optLanguage: 'Language',
      optLanguageHint: '“Automatic” follows Chrome’s display language.',
      langAuto: 'Automatic',
      langEn: 'English',
      langZh: '中文',
      optColors: 'What each highlight colour means',
      optColorsHint: 'Give each colour a meaning, the way you would with different pens on paper. The side panel can group notes by these meanings. Leave a box empty to use the default.',
      optUi: 'Interface',
      optToolbar: 'Show the highlight toolbar when I select text',
      optRelated: 'When I open a page that has related older notes, show a reminder in the bottom-right corner',
      optShortcuts: 'Shortcuts: <b>Alt+Shift+H</b> highlights the selected text, <b>Alt+Shift+D</b> turns the pen on and off. You can change them at chrome://extensions/shortcuts.',
      optRules: 'Automatic tag rules (optional)',
      optRulesHint: 'No AI is needed: the extension pulls keywords from your highlights and uses them as tags. You can also write rules, one per line, in the form “keyword1, keyword2 =&gt; tag”.',
      optRulesPlaceholder: 'For example:\nReact, Vue, frontend => frontend\nfunding, valuation, investor => startups\nsleep, exercise => health',
      optAi: 'AI organising (optional, off by default)',
      optAiEnable: 'Turn on AI organising (uses your own API key)',
      optAiProvider: 'Provider',
      optModel: 'Model',
      optModelDefault: '(default)',
      optAiAuto: 'Each time I save a note, have AI add tags and a one-line summary',
      optAiPrivacy: 'When this is on, the note text, page title and URL are sent to {0} using your key and billed to your account. Each provider key is stored only in this browser.',
      optTest: 'Test key',
      optSave: 'Save settings',
      optSaved: 'Saved ✓',
      optData: 'Data',
      optWipe: 'Delete all notes',
      optWipeHint: '(Consider exporting a backup first: side panel → More → Export backup)',
      optStats: '{0} notes from {1} sites, using about {2} KB.',
      optKeyFirst: 'Enter a key first',
      optTesting: 'Testing…',
      optTestOk: 'Works ✓ Sample tags: {0}',
      optTestFail: 'Failed: {0}',
      optConfirmWipe: 'Delete all notes? This can’t be undone.',
      screenshotOpen: 'Screenshot & annotate',
      screenshotTitle: 'Screenshot editor',
      screenshotBack: 'Back to notes',
      screenshotVisible: 'Capture visible screen',
      screenshotFullPage: 'Capture scrolling page',
      screenshotSelect: 'Select / crop',
      screenshotArrow: 'Arrow',
      screenshotText: 'Text',
      screenshotMosaic: 'Mosaic',
      screenshotRectangle: 'Rectangle',
      screenshotEllipse: 'Ellipse',
      screenshotBrush: 'Brush',
      screenshotSave: 'Save PNG',
      screenshotCaptureHint: 'Choose a capture mode. Screenshots stay in this browser until you save them.',
      screenshotSelectHint: 'Drag over the screenshot to crop it. Then choose an annotation tool.',
      screenshotTextPrompt: 'Text to add',
      screenshotCaptureLoading: 'Capturing page…',
      screenshotUnavailable: 'Screenshots are available on regular web pages. Open a page and try again.',
      screenshotCaptureError: 'Could not capture this page: {0}',
    },

    zh_CN: {
      appName: '划线笔记',
      listSep: '、',
      qOpen: '「',
      qClose: '」',

      color_yellow: '重点',
      color_green: '认同 / 想法',
      color_blue: '概念 / 知识',
      color_pink: '疑问 / 待查',
      inkShort: '✍️ 圈注',
      inkGroup: '✍️ 手绘圈注',

      copied: '已复制',
      saved: '已保存',
      deleted: '已删除',
      done: '完成',
      undo: '撤销',
      cancel: '取消',
      save: '保存',
      delete: '删除',
      copyMd: '复制 Markdown',
      notePlaceholder: '写点想法…',
      notePlaceholderKey: '写点想法…（Ctrl/⌘+Enter 保存）',
      tagsPlaceholder: '标签，用逗号分隔',
      autoLabel: '自动：',
      inkNoText: '（手绘标记，未识别到文字）',
      noTextRecognised: '（未识别到文字）',
      unknownError: '未知错误',

      selectTextFirst: '先选中一段文字',
      penOn: '画笔已开启：圈住或划线，松手即保存',
      penLabel: '✍️ 画笔',
      changeColor: '换颜色',
      penHint: '圈住文字或在下面划线 · Esc 退出',
      undone: '已撤销',
      inkSaved: '已保存圈注：{0}',
      inkSavedNoText: '已保存手绘标记',
      barNoteTitle: '高亮并写笔记',
      barNote: '✎ 笔记',
      barCopyTitle: '复制为 Markdown 引用',
      barCopy: '⧉ 引用',
      barPenTitle: '画笔圈注',
      noteSaved: '笔记已保存',
      relatedCount: '📚 你有 {0} 条相关笔记',
      relatedCountOne: '📚 你有 1 条相关笔记',
      relatedFrom: '来自 {0} · 关键词：{1}',
      clickIcon: '点工具栏上的插件图标即可查看',

      mdInk: '✍️ 圈注：{0}',
      mdInkNoText: '✍️ 手绘圈注（未识别到文字）',
      mdTitle: '我的划线笔记',
      mdExported: '导出时间：{0} · 共 {1} 条',

      menuHighlight: '高亮：{0}',
      menuHighlightNote: '高亮并写笔记',
      menuPen: '开启 / 关闭画笔圈注',
      menuPanel: '打开笔记面板',
      errNoKey: '还没有设置 API Key',
      errNoNote: '笔记不存在',
      errNoteDeleted: '笔记已删除',
      errRefusal: '模型拒绝处理这条内容',
      errNoResult: '没有拿到可用结果（{0}）',

      scopePage: '本页',
      scopeAll: '全部',
      groupBy: '分组方式',
      groupSite: '按网站',
      groupTag: '按标签',
      groupColor: '按颜色含义',
      groupDate: '按日期',
      groupNone: '不分组',
      searchPlaceholder: '搜索划线、笔记、标签、网站…',
      copyMdTitle: '把当前列表复制为 Markdown',
      more: '更多 ▾',
      exportMd: '导出 Markdown 文件',
      exportJson: '导出备份（JSON）',
      importJson: '导入备份（JSON）',
      aiAll: 'AI 整理未处理的笔记',
      settings: '设置',
      penBtnTitle: '在当前页面开启画笔（Alt+Shift+D）',
      localFile: '本地文件',
      noTags: '（无标签）',
      today: '今天',
      yesterday: '昨天',
      thisWeek: '本周',
      autoTagTitle: '自动生成的标签',
      actGo: '跳到原文',
      actEdit: '编辑笔记和标签',
      actCopy: '复制为 Markdown',
      actAi: '用 AI 生成标签和摘要',
      emptyCantNote: '这个页面不能做笔记（例如浏览器设置页）。<br/>切到「全部」查看所有笔记。',
      emptyPage: '本页还没有笔记。<br/>选中文字会出现高亮工具条，<br/>或按 <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> 用画笔圈注。',
      unresolved: '有 {0} 条划线没在当前页面上找到，可能是页面内容变了。笔记本身还在下面。',
      emptyAll: '还没有任何笔记。打开一个网页，选中文字试试。',
      emptyFilter: '没有符合条件的笔记。',
      relatedTitle: '📚 与本页相关的旧笔记',
      relatedWhy: '相关词：{0}',
      notFoundOnPage: '这条划线在页面上没找到，可能内容变了',
      confirmDelete: '删除这条笔记？',
      aiWorking: 'AI 整理中…',
      aiDone: 'AI 已添加标签和摘要',
      aiFailed: 'AI 整理失败：{0}',
      listEmpty: '列表是空的',
      exportFile: '划线笔记-{0}.md',
      backupFile: '划线笔记备份-{0}.json',
      imported: '已导入 {0} 条',
      importFailed: '导入失败：文件格式不对',
      nothingToOrganise: '没有待整理的笔记',
      aiProgress: 'AI 整理中 {0}/{1}…',
      aiStopped: 'AI 整理停止：{0}',
      organised: '已整理 {0} 条',
      penUnavailable: '这个页面不能使用画笔（可以刷新页面后再试）',

      optTitle: '划线笔记 · 设置',
      optHeading: '✍️ 划线笔记 · 设置',
      optLocal: '所有笔记默认只保存在这台电脑的浏览器里（chrome.storage.local），不会上传到任何地方。',
      optLanguage: '语言 Language',
      optLanguageHint: '选“自动”时跟随 Chrome 的界面语言。',
      langAuto: '自动',
      langEn: 'English',
      langZh: '中文',
      optColors: '高亮颜色的含义',
      optColorsHint: '像在纸上用不同颜色的笔一样，给每种颜色一个含义。侧边栏可以按颜色含义分组。留空就用默认含义。',
      optUi: '界面',
      optToolbar: '选中文字时显示高亮工具条',
      optRelated: '打开网页时，如果有相关的旧笔记，在右下角提示一下',
      optShortcuts: '快捷键：<b>Alt+Shift+H</b> 高亮选中文字，<b>Alt+Shift+D</b> 开关画笔。可以在 chrome://extensions/shortcuts 修改。',
      optRules: '自动标签规则（可选）',
      optRulesHint: '不需要任何 AI，插件会从划线内容里自动提取关键词作标签。你也可以写规则：每行一条，格式是「关键词1, 关键词2 =&gt; 标签」。',
      optRulesPlaceholder: '例如：\nReact, Vue, 前端 => 前端\n融资, 估值, 投资人 => 创业\n睡眠, 运动 => 健康',
      optAi: 'AI 整理（可选，默认关闭）',
      optAiEnable: '开启 AI 整理（使用你自己的 API Key）',
      optAiProvider: '服务提供方',
      optModel: '模型',
      optModelDefault: '（默认）',
      optAiAuto: '每次保存笔记后自动让 AI 补充标签和一句话摘要',
      optAiPrivacy: '开启后，被整理的笔记文字、网页标题和网址会使用你的 Key 发送给 {0}，费用由你的账户承担。各服务商的 Key 只保存在本机浏览器。',
      optTest: '测试 Key',
      optSave: '保存设置',
      optSaved: '已保存 ✓',
      optData: '数据',
      optWipe: '删除全部笔记',
      optWipeHint: '（建议先在侧边栏「更多 → 导出备份」）',
      optStats: '共 {0} 条笔记，来自 {1} 个网站，占用约 {2} KB。',
      optKeyFirst: '请先填写 Key',
      optTesting: '测试中…',
      optTestOk: '可以用 ✓ 示例标签：{0}',
      optTestFail: '失败：{0}',
      optConfirmWipe: '确定删除全部笔记吗？这一步无法撤销。',
      screenshotOpen: '截图和标注',
      screenshotTitle: '截图编辑器',
      screenshotBack: '返回笔记',
      screenshotVisible: '截取当前屏幕',
      screenshotFullPage: '滚动截取整页',
      screenshotSelect: '选择 / 裁剪',
      screenshotArrow: '箭头',
      screenshotText: '文字',
      screenshotMosaic: '马赛克',
      screenshotRectangle: '矩形',
      screenshotEllipse: '椭圆',
      screenshotBrush: '画笔',
      screenshotSave: '保存 PNG',
      screenshotCaptureHint: '选择截图方式。点击保存前，截图只保存在本机浏览器中。',
      screenshotSelectHint: '在截图上拖动以裁剪，然后选择标注工具。',
      screenshotTextPrompt: '输入要添加的文字',
      screenshotCaptureLoading: '正在截取网页…',
      screenshotUnavailable: '截图功能适用于普通网页。请先打开一个网页再试。',
      screenshotCaptureError: '无法截取此网页：{0}',
    },
  };

  function uiLanguage() {
    try {
      if (g.chrome && chrome.i18n && chrome.i18n.getUILanguage) return chrome.i18n.getUILanguage();
    } catch (e) {}
    return (g.navigator && navigator.language) || 'en';
  }

  /** 'auto' | 'en' | 'zh_CN' → 'en' | 'zh_CN' */
  HN.resolveLang = function (pref) {
    if (pref === 'en' || pref === 'zh_CN') return pref;
    return /^zh/i.test(uiLanguage()) ? 'zh_CN' : 'en';
  };

  HN.lang = HN.resolveLang('auto');

  HN.setLang = function (pref) {
    HN.lang = HN.resolveLang(pref);
    // only on our own pages (side panel, options); the content script never touches the page's <html lang>
    if (g.document && g.location && location.protocol === 'chrome-extension:') {
      document.documentElement.lang = HN.lang === 'zh_CN' ? 'zh-CN' : 'en';
    }
    return HN.lang;
  };

  /** Translate a key; {0}, {1}… are replaced by the extra arguments. */
  HN.t = function (key) {
    const args = Array.prototype.slice.call(arguments, 1);
    const dict = HN.MESSAGES[HN.lang] || HN.MESSAGES.en;
    let s = dict[key];
    if (s == null) s = HN.MESSAGES.en[key];
    if (s == null) return key;
    return s.replace(/\{(\d+)\}/g, (m, i) => (args[i] == null ? '' : String(args[i])));
  };

  /** Fill elements marked with data-i18n / data-i18n-html / data-i18n-title / data-i18n-placeholder. */
  HN.applyI18n = function (root) {
    root = root || document;
    root.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = HN.t(el.dataset.i18n)));
    root.querySelectorAll('[data-i18n-html]').forEach((el) => (el.innerHTML = HN.t(el.dataset.i18nHtml)));
    root.querySelectorAll('[data-i18n-title]').forEach((el) => (el.title = HN.t(el.dataset.i18nTitle)));
    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => (el.placeholder = HN.t(el.dataset.i18nPlaceholder)));
  };
})(globalThis);
