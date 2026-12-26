/* Highlight Notes / 划线笔记 · 截图笔记
 * 笔记列表里只放一张小缩略图，原图单独存在 chrome.storage.local 的 "shot:<id>" 键里，
 * 这样侧边栏读笔记列表时不会被大图拖慢。长图按比例缩小并尽量存成体积更小的 WebP。
 * 另外带一个不压缩的小 zip 写入器，导出 Markdown 时把图片一起打包。 */
(function (root) {
  const HN = (root.HN = root.HN || {});
  const KEY = (id) => 'shot:' + id;
  const MAX_SIDE = 16000; // 浏览器画布的安全边长
  const MAX_PIXELS = 24e6; // 超过就按比例缩小
  const THUMB_W = 320;
  const THUMB_H = 360; // 长图的缩略图只取开头一段

  const isImage = (d) => typeof d === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(d);

  function fitScale(w, h) {
    let s = 1;
    if (h > MAX_SIDE) s = Math.min(s, MAX_SIDE / h);
    if (w > MAX_SIDE) s = Math.min(s, MAX_SIDE / w);
    if (w * h * s * s > MAX_PIXELS) s = Math.min(s, Math.sqrt(MAX_PIXELS / (w * h)));
    return s;
  }

  function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function encode(canvas) {
    const s = fitScale(canvas.width, canvas.height);
    let src = canvas;
    if (s < 1) {
      src = canvasOf(canvas.width * s, canvas.height * s);
      const ctx = src.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, src.width, src.height);
    }
    const png = src.toDataURL('image/png');
    let full = png;
    try {
      const webp = src.toDataURL('image/webp', 0.92);
      if (isImage(webp) && webp.startsWith('data:image/webp') && webp.length < png.length) full = webp;
    } catch (_) {
      full = png;
    }
    const ts = Math.min(1, THUMB_W / src.width);
    const t = canvasOf(src.width * ts, Math.min(THUMB_H, src.height * ts));
    const tc = t.getContext('2d');
    tc.fillStyle = '#fff';
    tc.fillRect(0, 0, t.width, t.height);
    tc.drawImage(src, 0, 0, src.width, t.height / ts, 0, 0, t.width, t.height);
    let thumb = t.toDataURL('image/jpeg', 0.8);
    if (!isImage(thumb)) thumb = t.toDataURL('image/png');
    return { full, thumb: isImage(thumb) ? thumb : '', w: src.width, h: src.height };
  }

  function toBytes(dataUrl) {
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  HN.shots = {
    key: KEY,
    isImage,
    encode,
    toBytes,
    ext(d) {
      return /^data:image\/webp/.test(d) ? 'webp' : /^data:image\/jpeg/.test(d) ? 'jpg' : 'png';
    },

    /** 存成笔记。info.id 是已有笔记时只换图片，否则新建一条（需要 url / pageTitle）。 */
    async save(canvas, info) {
      info = info || {};
      const img = encode(canvas);
      const { notes } = await chrome.storage.local.get('notes');
      const all = notes || {};
      const now = Date.now();
      const old = info.id && all[info.id] && all[info.id].type === 'shot' ? all[info.id] : null;
      let note;
      if (old) {
        note = Object.assign({}, old);
      } else {
        const url = info.url || '';
        note = {
          id: HN.uid(),
          type: 'shot',
          url,
          pageTitle: info.pageTitle || url,
          site: info.site != null ? info.site : HN.siteOf(url),
          text: '',
          note: info.note || '',
          tags: info.tags || [],
          createdAt: now,
          pos: typeof info.pos === 'number' ? info.pos : 0,
        };
        if (HN.autoOrganize) {
          const settings = HN.store ? await HN.store.settings().catch(() => null) : null;
          HN.autoOrganize(note, settings);
        }
      }
      note.thumb = img.thumb;
      note.w = img.w;
      note.h = img.h;
      note.updatedAt = now;
      // 重新读一次，尽量不覆盖这期间别处写入的笔记
      const fresh = (await chrome.storage.local.get('notes')).notes || all;
      fresh[note.id] = note;
      await chrome.storage.local.set({ [KEY(note.id)]: img.full, notes: fresh });
      return { note, created: !old };
    },

    async get(id) {
      const k = KEY(id);
      const r = await chrome.storage.local.get(k);
      return isImage(r[k]) ? r[k] : null;
    },

    async getMany(ids) {
      const out = {};
      if (!ids || !ids.length) return out;
      const r = await chrome.storage.local.get(ids.map(KEY));
      ids.forEach((id) => {
        if (isImage(r[KEY(id)])) out[id] = r[KEY(id)];
      });
      return out;
    },

    async putMany(map) {
      const o = {};
      Object.keys(map || {}).forEach((id) => {
        if (isImage(map[id])) o[KEY(id)] = map[id];
      });
      if (Object.keys(o).length) await chrome.storage.local.set(o);
      return Object.keys(o).length;
    },

    async remove(id) {
      await chrome.storage.local.remove(KEY(id));
    },
  };

  // ---------- 不压缩的 zip（图片本身已经压缩过） ----------
  let CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        CRC_TABLE[n] = c >>> 0;
      }
    }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  /** files: [{ name, data: string | Uint8Array }] → Uint8Array（zip 文件内容） */
  HN.zipBytes = function (files) {
    const enc = new TextEncoder();
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [];
    const central = [];
    let offset = 0;
    files.forEach((f) => {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // 文件名是 UTF-8
      local.setUint16(8, 0, true); // 不压缩
      local.setUint16(10, time, true);
      local.setUint16(12, date, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true);
      local.setUint16(28, 0, true);
      parts.push(new Uint8Array(local.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true);
      c.setUint16(4, 20, true);
      c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true);
      c.setUint16(12, time, true);
      c.setUint16(14, date, true);
      c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true);
      c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const cdSize = central.reduce((s, p) => s + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
    let at = 0;
    all.forEach((p) => {
      out.set(p, at);
      at += p.length;
    });
    return out;
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
