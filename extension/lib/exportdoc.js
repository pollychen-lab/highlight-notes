/* Highlight Notes / 划线笔记 · 导出 PDF 和 PPT 共用的部分
 * - 三种样式：简洁（白底）、纸张（米色）、深色
 * - layoutSlides()：把笔记排成 16:9 幻灯片（单位是磅，960×540），同一份排版既用来生成 .pptx，也用来在导出页里预览
 * - toPptx()：自己写 PowerPoint 文件（.pptx 本身就是一个 zip），不用第三方库，不联网
 * - prepareImage()：长截图切成几段，WebP 转成 PowerPoint 能认的 PNG / JPEG（只在页面里用，需要画布）
 */
(function (root) {
  const HN = (root.HN = root.HN || {});

  const STYLES = {
    plain: { bg: 'FFFFFF', fg: '1F2328', muted: '6B7280', panel: 'F3F4F6', line: 'E5E7EB', accent: '2F6FED', serif: false },
    paper: { bg: 'FBF6EC', fg: '3A2E22', muted: '8C7B65', panel: 'F1E7D3', line: 'E3D6BE', accent: 'A5522A', serif: true },
    dark: { bg: '14181F', fg: 'E6EDF3', muted: '8D96A0', panel: '1F2630', line: '30363D', accent: '6EA8FF', serif: false },
  };
  const STYLE_IDS = Object.keys(STYLES);
  const styleOf = (id) => STYLES[id] || STYLES.plain;

  const W = 960; // 幻灯片宽（磅）
  const H = 540;
  const MX = 64; // 左右留白
  const LH = 1.35; // 估算用的行高倍数
  const EMU = 12700; // 1 磅 = 12700 EMU

  // ---------- 文字长度估算（排版用，不必精确） ----------
  const WIDE = /[\u1100-\u115f\u2e80-\u303f\u3040-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua960-\ua97f\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;
  function units(s) {
    let u = 0;
    for (const ch of s) u += WIDE.test(ch) ? 1 : /[A-Z@#%&mwMW]/.test(ch) ? 0.68 : ch === ' ' ? 0.3 : 0.52;
    return u;
  }
  function lineCount(text, size, width) {
    return String(text)
      .split('\n')
      .reduce((n, p) => n + Math.max(1, Math.ceil((units(p) * size) / (width * 0.94))), 0);
  }
  /** 在 sizes（从大到小）里挑能放下的最大字号；最小字号也放不下就截断并加省略号。 */
  function fitText(text, sizes, width, height) {
    text = String(text || '').trim();
    for (const size of sizes) {
      if (lineCount(text, size, width) * size * LH <= height) return { text, size, cut: false };
    }
    const size = sizes[sizes.length - 1];
    const chars = Array.from(text);
    let lo = 0;
    let hi = chars.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (lineCount(chars.slice(0, mid).join('') + '…', size, width) * size * LH <= height) lo = mid;
      else hi = mid - 1;
    }
    return { text: chars.slice(0, lo).join('').trimEnd() + '…', size, cut: true };
  }
  const textHeight = (f, width) => lineCount(f.text, f.size, width) * f.size * LH;

  const hex = (c, d) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim());
    if (m) return m[1].toUpperCase();
    const s = /^#?([0-9a-f]{3})$/i.exec(String(c || '').trim());
    return s ? s[1].replace(/./g, (x) => x + x).toUpperCase() : d;
  };

  // ---------- 排版 ----------
  /**
   * doc: { title, subtitle, appName, style, items: [{ kind: 'text'|'ink'|'shot', label, color, text, muted, note, tags, source, url, date, images: [{w,h,media}] }] }
   * media 是 doc.media 里的下标。返回 [{ bg, shapes }]，形状坐标单位是磅。
   */
  function layoutSlides(doc) {
    const st = styleOf(doc.style);
    const slides = [];
    const run = (text, size, color, extra) => Object.assign({ text, size, color }, extra || {});
    const para = (runs, align) => ({ runs: Array.isArray(runs) ? runs : [runs], align: align || 'l' });
    const serif = st.serif ? 'serif' : 'sans';

    // 标题页
    {
      const shapes = [];
      const tw = W - 2 * MX;
      const t = fitText(doc.title || doc.appName || '', [44, 40, 36, 32, 28], tw, 150);
      const th = textHeight(t, tw);
      const top = Math.max(120, (H - th) / 2 - 30);
      shapes.push({ t: 'rect', x: MX, y: top - 26, w: 64, h: 6, fill: st.accent });
      shapes.push({ t: 'text', x: MX, y: top, w: tw, h: th + 8, paras: [para(run(t.text, t.size, st.fg, { bold: true, font: serif }))] });
      if (doc.subtitle) shapes.push({ t: 'text', x: MX, y: top + th + 18, w: tw, h: 30, paras: [para(run(doc.subtitle, 18, st.muted))] });
      shapes.push({ t: 'text', x: MX, y: H - 46, w: tw, h: 20, paras: [para(run(doc.appName || '', 11, st.muted))] });
      slides.push({ bg: st.bg, shapes });
    }

    (doc.items || []).forEach((it) => {
      const parts = it.kind === 'shot' ? (it.images && it.images.length ? it.images : [null]) : [null];
      parts.forEach((img, pi) => {
        const shapes = [];
        const cw = W - 2 * MX;
        const color = hex(it.color, st.accent);
        // 上方的小标签：色点 + 含义
        const label = it.kind === 'shot' && parts.length > 1 ? it.partLabel(pi + 1, parts.length) : it.label;
        shapes.push({ t: 'dot', x: MX, y: 45, w: 10, h: 10, fill: color });
        shapes.push({ t: 'text', x: MX + 18, y: 40, w: cw - 18, h: 20, paras: [para(run(label || '', 12, st.muted))] });
        // 底部：来源（可点击）和日期
        const footY = H - 46;
        if (it.source) shapes.push({ t: 'text', x: MX, y: footY, w: cw - 190, h: 20, paras: [para(run(it.source, 11, st.muted, { link: /^https?:\/\//i.test(it.url || '') ? it.url : '' }))] });
        if (it.date) shapes.push({ t: 'text', x: W - MX - 180, y: footY, w: 180, h: 20, paras: [para(run(it.date, 11, st.muted), 'r')] });
        let bottom = footY - 16;
        const first = pi === 0;
        const tags = first && it.tags && it.tags.length ? it.tags.map((x) => '#' + x).join('  ') : '';
        if (tags) {
          const tg = fitText(tags, [13], cw, 22);
          shapes.push({ t: 'text', x: MX, y: bottom - 22, w: cw, h: 22, paras: [para(run(tg.text, 13, st.accent))] });
          bottom -= 22 + 12;
        }
        if (first && it.note) {
          const nw = cw - 32;
          const f = fitText(it.note, [18, 16, 14, 12], nw, it.kind === 'shot' ? 80 : 140);
          const nh = textHeight(f, nw) + 26;
          bottom -= nh;
          shapes.push({ t: 'text', x: MX, y: bottom, w: cw, h: nh, inset: 16, fill: st.panel, radius: true, paras: [para(run(f.text, f.size, st.fg))] });
          bottom -= 18;
        }
        const top = 72;
        if (it.kind === 'shot') {
          const aw = cw;
          const ah = bottom - top;
          if (img) {
            const s = Math.min(aw / img.w, ah / img.h);
            const w = img.w * s;
            const h = img.h * s;
            shapes.push({ t: 'img', x: MX + (aw - w) / 2, y: top + (ah - h) / 2, w, h, media: img.media, line: st.line, descr: label });
          } else {
            shapes.push({ t: 'text', x: MX, y: top, w: aw, h: ah, fill: st.panel, radius: true, anchor: 'ctr', paras: [para(run(it.missing || '', 14, st.muted), 'ctr')] });
          }
        } else {
          const qx = MX + 24;
          const qw = cw - 24;
          const ah = bottom - top;
          const f = fitText(it.text || '', [34, 30, 28, 24, 22, 20, 18, 16, 14], qw, ah);
          const qh = Math.min(ah, textHeight(f, qw));
          const qy = top + Math.max(0, (ah - qh) / 2);
          shapes.push({ t: 'rect', x: MX, y: qy + 4, w: 5, h: Math.max(24, qh - 8), fill: color });
          shapes.push({ t: 'text', x: qx, y: qy, w: qw, h: qh + 6, paras: [para(run(f.text, f.size, it.muted ? st.muted : st.fg, { font: serif }))] });
        }
        slides.push({ bg: st.bg, shapes });
      });
    });
    return slides;
  }

  // ---------- 生成 .pptx ----------
  const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  const NS_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const RT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const CT = 'application/vnd.openxmlformats-officedocument.';
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NSS = `xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"`;

  // XML 里不允许的控制字符和落单的代理项都去掉
  const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
  const xml = (s) => clean(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const emu = (pt) => Math.round(pt * EMU);
  const hasWide = (s) => WIDE.test(s);

  function rels(list) {
    return HEAD + `<Relationships xmlns="${NS_REL}">` + list.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${xml(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`).join('') + '</Relationships>';
  }
  const grpHead = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const xfrm = (s) => `<a:xfrm><a:off x="${emu(s.x)}" y="${emu(s.y)}"/><a:ext cx="${emu(Math.max(1, s.w))}" cy="${emu(Math.max(1, s.h))}"/></a:xfrm>`;
  const solid = (c) => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;

  function shapeXml(s, id, st, linkRel) {
    if (s.t === 'img') {
      return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}" descr="${xml(s.descr || '')}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
        `<p:blipFill><a:blip r:embed="${s.rel}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
        `<p:spPr>${xfrm(s)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="9525">${solid(s.line || st.line)}</a:ln></p:spPr></p:pic>`;
    }
    const geom = s.t === 'dot' ? 'ellipse' : s.radius ? 'roundRect' : 'rect';
    const av = s.radius ? '<a:avLst><a:gd name="adj" fmla="val 7000"/></a:avLst>' : '<a:avLst/>';
    const fill = s.fill ? solid(s.fill) : '<a:noFill/>';
    let body = '';
    if (s.t === 'text') {
      const ins = emu(s.inset || 0);
      const paras = s.paras.map((p) => {
        const runs = p.runs.map((r) => {
          const text = clean(r.text);
          const lang = hasWide(text) ? 'zh-CN' : 'en-US';
          const latin = r.font === 'serif' ? 'Georgia' : 'Arial';
          const ea = r.font === 'serif' ? 'SimSun' : 'Microsoft YaHei';
          const link = r.link && linkRel(r.link);
          return text.split('\n').map((line, i, arr) =>
            `<a:r><a:rPr lang="${lang}" sz="${Math.round(r.size * 100)}"${r.bold ? ' b="1"' : ''} dirty="0">${solid(r.color)}<a:latin typeface="${latin}"/><a:ea typeface="${ea}"/>${link ? `<a:hlinkClick r:id="${link}"/>` : ''}</a:rPr><a:t>${xml(line)}</a:t></a:r>` +
            (i < arr.length - 1 ? `<a:br><a:rPr lang="${lang}" sz="${Math.round(r.size * 100)}" dirty="0"/></a:br>` : '')).join('');
        }).join('');
        const algn = p.align === 'r' ? 'r' : p.align === 'ctr' ? 'ctr' : 'l';
        return `<a:p><a:pPr algn="${algn}"><a:lnSpc><a:spcPct val="112000"/></a:lnSpc></a:pPr>${runs}</a:p>`;
      }).join('');
      body = `<p:txBody><a:bodyPr wrap="square" lIns="${ins}" tIns="${ins ? emu(10) : 0}" rIns="${ins}" bIns="${ins ? emu(10) : 0}" anchor="${s.anchor || 't'}" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody>`;
    }
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${s.t === 'text' ? 'Text' : 'Shape'} ${id}"/><p:cNvSpPr${s.t === 'text' ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr>${xfrm(s)}<a:prstGeom prst="${geom}">${av}</a:prstGeom>${fill}<a:ln><a:noFill/></a:ln></p:spPr>${body}</p:sp>`;
  }

  function themeXml(st) {
    const c = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`;
    const font = (latin, ea) => `<a:latin typeface="${latin}"/><a:ea typeface="${ea}"/><a:cs typeface=""/><a:font script="Hans" typeface="${ea}"/>`;
    const three = (x) => x + x + x;
    return HEAD + `<a:theme xmlns:a="${NS_A}" name="Highlight Notes"><a:themeElements>` +
      `<a:clrScheme name="Highlight Notes">${c('dk1', st.fg)}${c('lt1', st.bg)}${c('dk2', st.muted)}${c('lt2', st.panel)}` +
      `${c('accent1', st.accent)}${c('accent2', 'FFE066')}${c('accent3', 'A6E3A1')}${c('accent4', '9CC9FF')}${c('accent5', 'FFB3C7')}${c('accent6', 'E5484D')}${c('hlink', st.accent)}${c('folHlink', st.muted)}</a:clrScheme>` +
      `<a:fontScheme name="Highlight Notes"><a:majorFont>${font(st.serif ? 'Georgia' : 'Arial', st.serif ? 'SimSun' : 'Microsoft YaHei')}</a:majorFont><a:minorFont>${font('Arial', 'Microsoft YaHei')}</a:minorFont></a:fontScheme>` +
      `<a:fmtScheme name="Highlight Notes"><a:fillStyleLst>${three('<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>')}</a:fillStyleLst>` +
      `<a:lnStyleLst>${three('<a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>')}</a:lnStyleLst>` +
      `<a:effectStyleLst>${three('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst>` +
      `<a:bgFillStyleLst>${three('<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>')}</a:bgFillStyleLst></a:fmtScheme>` +
      `</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
  }

  const textStyle = (sz) => `<a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="${sz}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr>`;

  /** slides: layoutSlides() 的结果；media: [{ bytes: Uint8Array, ext: 'png'|'jpeg' }]；返回 .pptx 文件内容（Uint8Array） */
  function toPptx(slides, media, meta) {
    meta = meta || {};
    const st = styleOf(meta.style);
    const files = [];
    const add = (name, data) => files.push({ name, data });
    const usedMedia = new Map(); // media 下标 → 包里的文件名

    const slideRels = [];
    slides.forEach((sl, i) => {
      const rl = [{ id: 'rId1', type: RT + 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }];
      const links = new Map();
      const linkRel = (url) => {
        if (!links.has(url)) {
          const id = 'rId' + (rl.length + 1);
          rl.push({ id, type: RT + 'hyperlink', target: url, external: true });
          links.set(url, id);
        }
        return links.get(url);
      };
      let id = 2;
      const shapes = sl.shapes.map((s) => {
        if (s.t === 'img') {
          const m = media[s.media];
          if (!m) return '';
          if (!usedMedia.has(s.media)) usedMedia.set(s.media, `image${usedMedia.size + 1}.${m.ext === 'png' ? 'png' : 'jpeg'}`);
          const rid = 'rId' + (rl.length + 1);
          rl.push({ id: rid, type: RT + 'image', target: '../media/' + usedMedia.get(s.media) });
          s = Object.assign({}, s, { rel: rid });
        }
        return shapeXml(s, id++, st, linkRel);
      }).join('');
      add(`ppt/slides/slide${i + 1}.xml`, HEAD + `<p:sld ${NSS}><p:cSld><p:bg><p:bgPr>${solid(sl.bg || st.bg)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${grpHead}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
      slideRels.push(rl);
    });
    slideRels.forEach((rl, i) => add(`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels(rl)));
    usedMedia.forEach((name, idx) => add('ppt/media/' + name, media[idx].bytes));

    const n = slides.length;
    const presRels = [{ id: 'rId1', type: RT + 'slideMaster', target: 'slideMasters/slideMaster1.xml' }];
    for (let i = 0; i < n; i++) presRels.push({ id: 'rId' + (i + 2), type: RT + 'slide', target: `slides/slide${i + 1}.xml` });
    presRels.push(
      { id: 'rId' + (n + 2), type: RT + 'presProps', target: 'presProps.xml' },
      { id: 'rId' + (n + 3), type: RT + 'viewProps', target: 'viewProps.xml' },
      { id: 'rId' + (n + 4), type: RT + 'theme', target: 'theme/theme1.xml' },
      { id: 'rId' + (n + 5), type: RT + 'tableStyles', target: 'tableStyles.xml' }
    );
    const sldIds = slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('');
    add('ppt/presentation.xml', HEAD + `<p:presentation ${NSS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${sldIds}</p:sldIdLst><p:sldSz cx="${emu(W)}" cy="${emu(H)}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>${textStyle(1800)}</p:defaultTextStyle></p:presentation>`);
    add('ppt/_rels/presentation.xml.rels', rels(presRels));
    add('ppt/slideMasters/slideMaster1.xml', HEAD + `<p:sldMaster ${NSS}><p:cSld><p:bg><p:bgPr>${solid(st.bg)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${grpHead}</p:spTree></p:cSld>` +
      '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
      `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${textStyle(4400)}</p:titleStyle><p:bodyStyle>${textStyle(2400)}</p:bodyStyle><p:otherStyle>${textStyle(1800)}</p:otherStyle></p:txStyles></p:sldMaster>`);
    add('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([{ id: 'rId1', type: RT + 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }, { id: 'rId2', type: RT + 'theme', target: '../theme/theme1.xml' }]));
    add('ppt/slideLayouts/slideLayout1.xml', HEAD + `<p:sldLayout ${NSS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${grpHead}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
    add('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([{ id: 'rId1', type: RT + 'slideMaster', target: '../slideMasters/slideMaster1.xml' }]));
    add('ppt/theme/theme1.xml', themeXml(st));
    add('ppt/presProps.xml', HEAD + `<p:presentationPr ${NSS}/>`);
    add('ppt/viewProps.xml', HEAD + `<p:viewPr ${NSS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`);
    add('ppt/tableStyles.xml', HEAD + `<a:tblStyleLst xmlns:a="${NS_A}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`);

    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    add('docProps/core.xml', HEAD + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      `<dc:title>${xml(meta.title || '')}</dc:title><dc:creator>${xml(meta.appName || 'Highlight Notes')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
    add('docProps/app.xml', HEAD + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Highlight Notes</Application><PresentationFormat>Widescreen</PresentationFormat><Slides>${n}</Slides></Properties>`);
    add('_rels/.rels', rels([
      { id: 'rId1', type: RT + 'officeDocument', target: 'ppt/presentation.xml' },
      { id: 'rId2', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' },
      { id: 'rId3', type: RT + 'extended-properties', target: 'docProps/app.xml' },
    ]));

    const over = (part, type) => `<Override PartName="${part}" ContentType="${type}"/>`;
    const types = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' +
      over('/ppt/presentation.xml', CT + 'presentationml.presentation.main+xml') +
      over('/ppt/slideMasters/slideMaster1.xml', CT + 'presentationml.slideMaster+xml') +
      over('/ppt/slideLayouts/slideLayout1.xml', CT + 'presentationml.slideLayout+xml') +
      over('/ppt/theme/theme1.xml', CT + 'theme+xml') +
      over('/ppt/presProps.xml', CT + 'presentationml.presProps+xml') +
      over('/ppt/viewProps.xml', CT + 'presentationml.viewProps+xml') +
      over('/ppt/tableStyles.xml', CT + 'presentationml.tableStyles+xml') +
      slides.map((_, i) => over(`/ppt/slides/slide${i + 1}.xml`, CT + 'presentationml.slide+xml')).join('') +
      over('/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml') +
      over('/docProps/app.xml', CT + 'extended-properties+xml') +
      '</Types>';
    files.unshift({ name: '[Content_Types].xml', data: types });
    return HN.zipBytes(files);
  }

  // ---------- 图片：切长图、转格式（页面里用） ----------
  function loadImage(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('image'));
      im.src = src;
    });
  }
  /**
   * 长图按 maxRatio（高 / 宽）切成几段，最多 maxParts 段；宽度超过 maxW 时等比缩小。
   * needPlain = true 时（PPT 用）WebP 一律转成 PNG / JPEG。返回 [{ src, w, h, ext }]，src 是 data URL。
   */
  async function prepareImage(dataUrl, opts) {
    opts = opts || {};
    const maxRatio = opts.maxRatio || 1.2;
    const sliceRatio = opts.sliceRatio || maxRatio;
    const maxParts = opts.maxParts || 10;
    const maxW = opts.maxW || 2400;
    const im = await loadImage(dataUrl);
    const w0 = im.naturalWidth || im.width;
    const h0 = im.naturalHeight || im.height;
    const type = /^data:image\/png/.test(dataUrl) ? 'png' : /^data:image\/jpeg/.test(dataUrl) ? 'jpeg' : 'webp';
    const plainOk = !opts.needPlain || type !== 'webp';
    if (h0 / w0 <= maxRatio && w0 <= maxW && plainOk) return [{ src: dataUrl, w: w0, h: h0, ext: type }];
    const s = Math.min(1, maxW / w0);
    const segH0 = h0 / w0 <= maxRatio ? h0 : Math.max(w0 * sliceRatio, h0 / maxParts);
    const parts = Math.ceil(h0 / segH0 - 0.02);
    const out = [];
    const outType = type === 'png' ? 'png' : 'jpeg';
    for (let i = 0; i < parts; i++) {
      const sy = Math.round(i * segH0);
      const sh = (i === parts - 1 ? h0 : Math.min(h0, Math.round((i + 1) * segH0))) - sy; // 最后一段一直切到底
      if (sh <= 0) break;
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * s));
      c.height = Math.max(1, Math.round(sh * s));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, 0, sy, w0, sh, 0, 0, c.width, c.height);
      out.push({ src: c.toDataURL(outType === 'png' ? 'image/png' : 'image/jpeg', 0.92), w: c.width, h: c.height, ext: outType });
    }
    return out;
  }

  HN.exportdoc = { STYLES, STYLE_IDS, styleOf, layoutSlides, toPptx, prepareImage, fitText, lineCount, SLIDE: { W, H } };
})(typeof globalThis !== 'undefined' ? globalThis : self);
