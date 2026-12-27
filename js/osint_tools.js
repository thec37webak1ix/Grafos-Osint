window.Grafos = window.Grafos || {};

(function () {
  // 1. SHA-256 via WebCrypto (100% local)
  async function computeSha256FromBuffer(buffer) {
    if (!window.crypto?.subtle) return '';
    try {
      const hashBuf = await window.crypto.subtle.digest('SHA-256', buffer);
      return [...new Uint8Array(hashBuf)].map(b => b.toString(16).padStart(2, '0')).join('');
    } catch {
      return '';
    }
  }

  async function computeSha256FromDataUrl(dataUrl) {
    if (!dataUrl) return '';
    try {
      const comma = dataUrl.indexOf(',');
      if (comma === -1) return '';
      const meta = dataUrl.slice(0, comma);
      const body = dataUrl.slice(comma + 1);
      let bytes;
      if (meta.includes(';base64')) {
        const bin = atob(body);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      } else {
        bytes = new TextEncoder().encode(decodeURIComponent(body));
      }
      return await computeSha256FromBuffer(bytes.buffer);
    } catch {
      return '';
    }
  }

  // 2. Pure-JS JPEG EXIF Extractor (APP1 TIFF/IFD0 + ExifIFD + GPS IFD)
  function extractJpegExif(buffer) {
    try {
      const view = new DataView(buffer);
      if (view.byteLength < 12 || view.getUint16(0, false) !== 0xFFD8) return null;
      let offset = 2;
      while (offset + 4 < view.byteLength) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xFFE1) {
          // APP1
          const len = view.getUint16(offset, false);
          if (view.getUint32(offset + 2, false) === 0x45786966 && view.getUint16(offset + 6, false) === 0x0000) {
            return parseTiffExif(view, offset + 8, offset + len);
          }
          offset += len;
        } else if ((marker & 0xFF00) !== 0xFF00) {
          break;
        } else {
          if (marker === 0xFFDA || marker === 0xFFD9) break;
          const segLen = view.getUint16(offset, false);
          offset += segLen;
        }
      }
    } catch { /* ignore malformed EXIF */ }
    return null;
  }

  function parseTiffExif(view, tiffStart, maxEnd) {
    if (tiffStart + 8 > maxEnd) return null;
    const endian = view.getUint16(tiffStart, false);
    const le = endian === 0x4949;
    if (!le && endian !== 0x4D4D) return null;
    if (view.getUint16(tiffStart + 2, le) !== 0x002A) return null;
    const ifd0Off = view.getUint32(tiffStart + 4, le);

    const readAscii = (valOff, count) => {
      if (valOff + count > view.byteLength) return '';
      let out = '';
      for (let i = 0; i < count; i++) {
        const c = view.getUint8(valOff + i);
        if (c === 0) break;
        out += String.fromCharCode(c);
      }
      return out.trim();
    };

    const readRational = (valOff) => {
      if (valOff + 8 > view.byteLength) return 0;
      const num = view.getUint32(valOff, le);
      const den = view.getUint32(valOff + 4, le);
      return den ? num / den : 0;
    };

    const readIfd = (relOffset) => {
      const base = tiffStart + relOffset;
      if (base + 2 > view.byteLength) return {};
      const entries = view.getUint16(base, le);
      const tags = {};
      for (let i = 0; i < entries; i++) {
        const eOff = base + 2 + i * 12;
        if (eOff + 12 > view.byteLength) break;
        const tag = view.getUint16(eOff, le);
        const type = view.getUint16(eOff + 2, le);
        const count = view.getUint32(eOff + 4, le);
        const valFieldOff = eOff + 8;
        const typeSize = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[type] || 1;
        const totalBytes = count * typeSize;
        const dataOff = totalBytes <= 4 ? valFieldOff : tiffStart + view.getUint32(valFieldOff, le);

        if (type === 2) {
          tags[tag] = readAscii(dataOff, count);
        } else if (type === 3 && count === 1) {
          tags[tag] = view.getUint16(valFieldOff, le);
        } else if (type === 4 && count === 1) {
          tags[tag] = view.getUint32(valFieldOff, le);
        } else if (type === 5) {
          if (count === 1) tags[tag] = readRational(dataOff);
          else {
            const arr = [];
            for (let k = 0; k < Math.min(count, 6); k++) arr.push(readRational(dataOff + k * 8));
            tags[tag] = arr;
          }
        }
      }
      return tags;
    };

    const ifd0 = readIfd(ifd0Off);
    const out = {};
    if (ifd0[0x010F]) out.make = ifd0[0x010F];
    if (ifd0[0x0110]) out.model = ifd0[0x0110];
    if (ifd0[0x0131]) out.software = ifd0[0x0131];
    if (ifd0[0x0132]) out.dateTime = ifd0[0x0132];

    if (ifd0[0x8769]) {
      const exifIfd = readIfd(ifd0[0x8769]);
      if (exifIfd[0x9003]) out.dateTimeOriginal = exifIfd[0x9003];
    }

    if (ifd0[0x8825]) {
      const gps = readIfd(ifd0[0x8825]);
      const dmsToDec = (arr, ref) => {
        if (!Array.isArray(arr) || arr.length < 3) return null;
        let dec = arr[0] + arr[1] / 60 + arr[2] / 3600;
        if (ref === 'S' || ref === 'W') dec = -dec;
        return Number(dec.toFixed(6));
      };
      const lat = dmsToDec(gps[0x0002], gps[0x0001]);
      const lon = dmsToDec(gps[0x0004], gps[0x0003]);
      if (lat !== null && lon !== null && !Number.isNaN(lat) && !Number.isNaN(lon)) {
        out.lat = lat;
        out.lon = lon;
      }
    }

    return Object.keys(out).length ? out : null;
  }

  // 3. Defang / Refang & Offline IoC Extractor
  const REFANG_TOKEN_RE = /(hxxps?)(?=(?:\[:\]|:)\/\/|\[:\/\/\]|\(:\/\/\))|\[:\/\/\]|\(:\/\/\)|\{:\/\/\}|\[:\]|\(:\)|\{:\}|\[\.\]|\(\.\)|\{\.\}|\[@\]|\(at\)|\[at\]|\{@\}/gi;

  const NON_DOMAIN_EXTS = new Set([
    'txt', 'log', 'json', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env',
    'md', 'markdown', 'csv', 'tsv', 'sql', 'db', 'sqlite',
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'rtf',
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'tiff',
    'mp3', 'mp4', 'wav', 'avi', 'mov', 'mkv', 'webm', 'ogg', 'flac',
    'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz',
    'exe', 'dll', 'sys', 'bin', 'iso', 'img', 'apk', 'ipa', 'msi', 'deb', 'rpm', 'dmg',
    'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'css', 'scss', 'less', 'html', 'htm',
    'php', 'asp', 'aspx', 'jsp', 'py', 'pyc', 'ipynb', 'rb', 'java', 'class', 'jar',
    'go', 'rs', 'c', 'cpp', 'h', 'hpp', 'cs', 'ps1', 'bat', 'cmd', 'vbs', 'sh',
    'eml', 'msg', 'pcap', 'pcapng', 'evtx', 'kdbx', 'grafos', 'stix', 'graphml', 'geojson', 'kml'
  ]);

  function refangTokenValue(tok) {
    const low = tok.toLowerCase();
    if (low === 'hxxp') return 'http';
    if (low === 'hxxps') return 'https';
    if (low === '[://]' || low === '(://)' || low === '{://}') return '://';
    if (low === '[:]' || low === '(:)' || low === '{:}') return ':';
    if (low === '[.]' || low === '(.)' || low === '{.}') return '.';
    if (low === '[@]' || low === '(at)' || low === '[at]' || low === '{@}') return '@';
    return tok;
  }

  function refangWithOrigin(text) {
    const raw = String(text ?? '');
    if (!raw) return { text: '', isMod: [], anyMod: false };
    REFANG_TOKEN_RE.lastIndex = 0;
    let out = '';
    const isMod = [];
    let lastIdx = 0;
    let anyMod = false;
    let m;

    while ((m = REFANG_TOKEN_RE.exec(raw)) !== null) {
      if (m.index > lastIdx) {
        const plain = raw.slice(lastIdx, m.index);
        out += plain;
        for (let i = 0; i < plain.length; i++) isMod.push(false);
      }
      const repl = refangTokenValue(m[0]);
      out += repl;
      for (let i = 0; i < repl.length; i++) isMod.push(true);
      anyMod = true;
      lastIdx = m.index + m[0].length;
    }

    if (lastIdx < raw.length) {
      const tail = raw.slice(lastIdx);
      out += tail;
      for (let i = 0; i < tail.length; i++) isMod.push(false);
    }

    return { text: out, isMod, anyMod };
  }

  function refangText(text) {
    const { text: norm } = refangWithOrigin(text);
    return norm.replace(/\b(https?)(?=:\/\/)/gi, m => m.toLowerCase());
  }

  function defangHostOrIp(host) {
    return String(host || '').replace(/\./g, '[.]');
  }

  function defangText(text) {
    const raw = String(text ?? '');
    if (!raw) return '';
    // Single-pass alternation: URL scheme+authority, Email, IPv4, Bare domain
    const tokenRe = /(https?:\/\/[^\s\/?#<>"')\]]+)|([a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+)|((?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\d.]))|((?<![a-z0-9_/.@-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?![a-z0-9_.-]))/gi;

    return raw.replace(tokenRe, (match, urlTok, emailTok, ipTok, domTok) => {
      if (urlTok) {
        const trailMatch = urlTok.match(/([.,;:!?]+)$/);
        const trail = trailMatch ? trailMatch[1] : '';
        const core = trail ? urlTok.slice(0, -trail.length) : urlTok;
        const sepIdx = core.indexOf('://');
        const scheme = core.slice(0, sepIdx).toLowerCase().replace(/^http/, 'hxxp');
        let auth = core.slice(sepIdx + 3);
        let userInfo = '';
        const atIdx = auth.lastIndexOf('@');
        if (atIdx !== -1) {
          userInfo = auth.slice(0, atIdx) + '[@]';
          auth = auth.slice(atIdx + 1);
        }
        let port = '';
        const portMatch = auth.match(/^(\[[^\]]+\]|[^:]+)(:\d+)$/);
        if (portMatch) {
          auth = portMatch[1];
          port = portMatch[2];
        }
        return `${scheme}://${userInfo}${defangHostOrIp(auth)}${port}${trail}`;
      }
      if (emailTok) {
        const atIdx = emailTok.lastIndexOf('@');
        const local = emailTok.slice(0, atIdx);
        const dom = emailTok.slice(atIdx + 1);
        return `${local}[@]${defangHostOrIp(dom)}`;
      }
      if (ipTok) {
        return defangHostOrIp(ipTok);
      }
      if (domTok) {
        const parts = domTok.split('.');
        const tld = parts[parts.length - 1].toLowerCase();
        if (NON_DOMAIN_EXTS.has(tld)) return domTok;
        return defangHostOrIp(domTok);
      }
      return match;
    });
  }

  function extractIoCs(text) {
    const raw = String(text || '');
    const { text: norm, isMod, anyMod } = refangWithOrigin(raw);
    const results = [];
    const seen = new Map();

    const sliceWasDefanged = (start, end) => {
      if (!anyMod || start < 0) return false;
      for (let i = start; i < end && i < isMod.length; i++) {
        if (isMod[i]) return true;
      }
      return false;
    };

    const add = (value, type, labelType, wasDefanged = false) => {
      const v = value.trim();
      const key = `${type}::${v.toLowerCase()}`;
      if (!v) return;
      if (seen.has(key)) {
        if (wasDefanged) seen.get(key).wasDefanged = true;
        return;
      }
      const item = { value: v, type, labelType, wasDefanged: Boolean(wasDefanged) };
      seen.set(key, item);
      results.push(item);
    };

    const scan = (re, handler) => {
      for (const m of norm.matchAll(re)) {
        handler(m);
      }
    };

    scan(/https?:\/\/[^\s<>"')\]]+/gi, m => {
      let u = m[0];
      const trail = u.match(/[.,;:!?]+$/);
      const end = trail ? m.index + u.length - trail[0].length : m.index + u.length;
      if (trail) u = u.slice(0, -trail[0].length);
      if (u.length > 8) add(u, 'url', 'URL', sliceWasDefanged(m.index, end));
    });
    scan(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, m => {
      add(m[0], 'email', 'Email', sliceWasDefanged(m.index, m.index + m[0].length));
    });
    scan(/\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g, m => {
      add(m[0], 'ipv4', 'IPv4', sliceWasDefanged(m.index, m.index + m[0].length));
    });
    scan(/\b0x[a-fA-F0-9]{64}\b/g, m => {
      add(m[0], 'transaction', 'TX EVM', sliceWasDefanged(m.index, m.index + m[0].length));
    });
    scan(/\b[a-f0-9]{64}\b/gi, m => {
      if (!seen.has(`transaction::${`0x${m[0]}`.toLowerCase()}`)) {
        add(m[0], 'ioc', 'SHA-256 / TXID', sliceWasDefanged(m.index, m.index + m[0].length));
      }
    });
    scan(/\b[a-f0-9]{40}\b/gi, m => {
      add(m[0], 'ioc', 'SHA-1', sliceWasDefanged(m.index, m.index + m[0].length));
    });
    scan(/\b[a-f0-9]{32}\b/gi, m => {
      add(m[0], 'ioc', 'MD5', sliceWasDefanged(m.index, m.index + m[0].length));
    });
    scan(/\b(?:bc1[a-z0-9]{25,59}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|0x[a-fA-F0-9]{40}|T[1-9A-HJ-NP-Za-km-z]{33})\b/g, m => {
      add(m[0], 'crypto_wallet', 'Wallet', sliceWasDefanged(m.index, m.index + m[0].length));
    });
    scan(/(?:^|[\s,(;])(\+\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,5})\b/g, m => {
      const cleaned = m[1];
      const offset = m.index + m[0].indexOf(cleaned);
      add(cleaned, 'phone_num', 'Teléfono', sliceWasDefanged(offset, offset + cleaned.length));
    });
    scan(/\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|es|mx|co|ar|cl|pe|ru|cn|de|fr|uk|info|biz|xyz|top|onion|dev|app|gov|edu|me|ai|cc|tv|us|ca|br|it|nl|ua|tr|in|jp|kr|au|ch|se|no|be|at|pt|ro|cz|gr|il|za|nz|sg|hk|tw|ir|su|pro|site|online|tech|cloud|store|shop|club|live|space|fun|pw|tk|ml|ga|cf|gq|link|click|icu|vip|work|world|today|email|support|security|network|systems|arpa)\b/gi, m => {
      add(m[0].toLowerCase(), 'domain', 'Dominio', sliceWasDefanged(m.index, m.index + m[0].length));
    });
    scan(/(?:^|[\s(])(@[a-zA-Z0-9_]{3,32})\b/g, m => {
      const handle = m[1];
      const offset = m.index + m[0].indexOf(handle);
      add(handle, 'alias', 'Usuario @', sliceWasDefanged(offset, offset + handle.length));
    });

    return results;
  }

  // 4. CSV / TSV parser (RFC-4180 basic)
  function parseDelimited(text, delimiter = 'auto') {
    const lines = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim());
    if (lines.length === 0) return [];
    const sep = delimiter === 'auto'
      ? (lines[0].includes('\t') ? '\t' : (lines[0].includes(';') && !lines[0].includes(',') ? ';' : ','))
      : delimiter;

    return lines.map(line => {
      const cols = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === sep && !inQuotes) {
          cols.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur.trim());
      return cols;
    });
  }

  // 5. Mathematical OSINT Tools
  function decodeDiscordSnowflake(idStr) {
    const clean = String(idStr || '').trim();
    if (!/^\d{15,22}$/.test(clean)) return null;
    const id = BigInt(clean);
    const DISCORD_EPOCH = 1420070400000n;
    const timestampMs = Number((id >> 22n) + DISCORD_EPOCH);
    const workerId = Number((id & 0x3E0000n) >> 17n);
    const processId = Number((id & 0x1F000n) >> 12n);
    const increment = Number(id & 0xFFFn);
    const date = new Date(timestampMs);
    return {
      iso: date.toISOString(),
      local: date.toLocaleString(),
      unixSec: Math.floor(timestampMs / 1000),
      workerId,
      processId,
      increment
    };
  }

  function calcCidr(cidrStr) {
    const m = String(cidrStr || '').trim().match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/);
    if (!m) return null;
    const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    const prefix = Number(m[5]);
    if (octets.some(o => o < 0 || o > 255) || prefix < 0 || prefix > 32) return null;

    const ipInt = (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
    const maskInt = prefix === 0 ? 0 : ((0xFFFFFFFF << (32 - prefix)) >>> 0);
    const netInt = (ipInt & maskInt) >>> 0;
    const bcastInt = (netInt | (~maskInt >>> 0)) >>> 0;
    const toIp = (n) => `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
    const total = Math.pow(2, 32 - prefix);
    const usable = prefix >= 31 ? total : Math.max(0, total - 2);
    const firstHost = prefix >= 31 ? netInt : (netInt + 1) >>> 0;
    const lastHost = prefix >= 31 ? bcastInt : (bcastInt - 1) >>> 0;

    return {
      cidr: `${toIp(netInt)}/${prefix}`,
      network: toIp(netInt),
      broadcast: toIp(bcastInt),
      mask: toIp(maskInt),
      firstHost: toIp(firstHost),
      lastHost: toIp(lastHost),
      totalAddresses: total,
      usableHosts: usable
    };
  }

  function convertTimestamp(input) {
    const s = String(input || '').trim();
    if (!s) return null;
    let ms;
    if (/^-?\d+(\.\d+)?$/.test(s)) {
      const n = Number(s);
      ms = Math.abs(n) < 1e12 ? n * 1000 : n;
    } else {
      ms = Date.parse(s);
    }
    if (Number.isNaN(ms)) return null;
    const d = new Date(ms);
    return {
      unixSec: Math.floor(ms / 1000),
      unixMs: Math.round(ms),
      iso: d.toISOString(),
      local: d.toLocaleString()
    };
  }

  function encodeDecode(mode, input) {
    const s = String(input || '');
    if (mode === 'b64_enc') {
      const bytes = new TextEncoder().encode(s);
      let bin = '';
      bytes.forEach(b => { bin += String.fromCharCode(b); });
      return btoa(bin);
    }
    if (mode === 'b64_dec') {
      const bin = atob(s.trim());
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }
    if (mode === 'hex_enc') {
      return [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, '0')).join(' ');
    }
    if (mode === 'hex_dec') {
      const clean = s.replace(/[^a-fA-F0-9]/g, '');
      const bytes = new Uint8Array(clean.length / 2);
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
      return new TextDecoder().decode(bytes);
    }
    if (mode === 'url_enc') return encodeURIComponent(s);
    if (mode === 'url_dec') return decodeURIComponent(s);
    return s;
  }

  function parseCoordsPair(input) {
    const s = String(input || '').trim();
    // Decimal pair: "40.416775, -3.703790"
    const dec = s.match(/(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/);
    if (dec) {
      const lat = Number(dec[1]);
      const lon = Number(dec[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        const toDms = (val, pos, neg) => {
          const dir = val >= 0 ? pos : neg;
          const abs = Math.abs(val);
          const d = Math.floor(abs);
          const mFloat = (abs - d) * 60;
          const m = Math.floor(mFloat);
          const sec = ((mFloat - m) * 60).toFixed(2);
          return `${d}°${m}'${sec}"${dir}`;
        };
        return { lat, lon, dms: `${toDms(lat, 'N', 'S')} ${toDms(lon, 'E', 'W')}` };
      }
    }
    // DMS pair: 40°25'0.4"N 3°42'13.6"W
    const dmsRe = /(\d{1,3})[°\s]+(\d{1,2})['′\s]+(\d{1,2}(?:\.\d+)?)["″\s]*([NSns])[,\s]+(\d{1,3})[°\s]+(\d{1,2})['′\s]+(\d{1,2}(?:\.\d+)?)["″\s]*([EWew])/;
    const dm = s.match(dmsRe);
    if (dm) {
      let lat = Number(dm[1]) + Number(dm[2]) / 60 + Number(dm[3]) / 3600;
      if (dm[4].toUpperCase() === 'S') lat = -lat;
      let lon = Number(dm[5]) + Number(dm[6]) / 60 + Number(dm[7]) / 3600;
      if (dm[8].toUpperCase() === 'W') lon = -lon;
      return { lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)), dms: s };
    }
    return null;
  }

  // 6. GeoJSON / KML exporter from graph nodes
  function extractGeoFeatures(graph) {
    const features = [];
    (graph.nodes || []).forEach(n => {
      let coords = null;
      const texts = [n.label, n.subtitle, n.notes, ...(n.properties || []).map(p => p.value)];
      if (n.socialData?.fields) texts.push(...Object.values(n.socialData.fields));
      for (const t of texts) {
        const parsed = parseCoordsPair(t);
        if (parsed) { coords = parsed; break; }
      }
      if (!coords && n.exif?.lat !== undefined && n.exif?.lon !== undefined) {
        coords = { lat: n.exif.lat, lon: n.exif.lon };
      }
      if (!coords && Array.isArray(n.evidences)) {
        for (const ev of n.evidences) {
          if (ev.exif?.lat !== undefined && ev.exif?.lon !== undefined) {
            coords = { lat: ev.exif.lat, lon: ev.exif.lon };
            break;
          }
        }
      }
      if (coords) {
        features.push({
          id: n.id,
          name: n.label,
          subtitle: n.subtitle || '',
          type: n.type,
          tlp: n.tlp || 'CLEAR',
          eventDate: n.eventDate || '',
          notes: n.notes || '',
          lat: coords.lat,
          lon: coords.lon
        });
      }
    });
    return features;
  }

  function buildGeoJSON(graph) {
    const feats = extractGeoFeatures(graph);
    return {
      count: feats.length,
      json: JSON.stringify({
        type: 'FeatureCollection',
        name: graph.projectTitle || 'Grafos OSINT',
        features: feats.map(f => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [f.lon, f.lat] },
          properties: {
            id: f.id,
            name: f.name,
            subtitle: f.subtitle,
            type: f.type,
            tlp: f.tlp,
            eventDate: f.eventDate,
            notes: f.notes
          }
        }))
      }, null, 2)
    };
  }

  function buildKML(graph) {
    const feats = extractGeoFeatures(graph);
    const escXml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const placemarks = feats.map(f => `    <Placemark>
      <name>${escXml(f.name)}</name>
      <description>${escXml([f.subtitle, f.eventDate, f.notes].filter(Boolean).join(' | '))}</description>
      <Point><coordinates>${f.lon},${f.lat},0</coordinates></Point>
    </Placemark>`).join('\n');

    return {
      count: feats.length,
      kml: `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escXml(graph.projectTitle || 'Grafos OSINT')}</name>
${placemarks}
  </Document>
</kml>`
    };
  }

  // 7. STIX 2.1 Bundle Parser
  const STANDARD_STIX_TLP = {
    'marking-definition--613f2e26-407d-48c7-9eca-b8e91df99dc9': 'CLEAR',
    'marking-definition--94868c89-83c2-464b-929b-a1a8aa3c8487': 'CLEAR',
    'marking-definition--34098fce-860f-48ae-8e50-ebd3cc5e41da': 'GREEN',
    'marking-definition--bab4a63c-aed9-4cf5-a766-dfca5abac2bb': 'GREEN',
    'marking-definition--f88d31f6-486f-44da-b317-01333bde0b82': 'AMBER',
    'marking-definition--55d920b0-5e8b-4f79-9ee9-91f868d9b421': 'AMBER',
    'marking-definition--939a9414-2ddd-4d32-a0cd-375ea402b003': 'AMBER',
    'marking-definition--5e57c739-391a-4eb3-b6be-7d15ca92d5ed': 'RED',
    'marking-definition--e828b379-4e03-4974-9ac4-e93a87150614': 'RED'
  };

  const STIX_SDO_TYPES = new Set([
    'threat-actor', 'intrusion-set', 'campaign', 'identity', 'malware',
    'vulnerability', 'infrastructure', 'tool', 'attack-pattern', 'location',
    'indicator', 'ipv4-addr', 'ipv6-addr', 'domain-name', 'url', 'email-addr', 'file'
  ]);

  function normalizeTlpValue(val) {
    const u = String(val || '').trim().toUpperCase().replace(/^TLP:/, '');
    if (u === 'WHITE' || u === 'CLEAR') return 'CLEAR';
    if (u === 'GREEN') return 'GREEN';
    if (u === 'AMBER' || u === 'AMBER+STRICT') return 'AMBER';
    if (u === 'RED') return 'RED';
    return null;
  }

  function resolveStixTlp(obj, markingMap) {
    const refs = Array.isArray(obj.object_marking_refs) ? obj.object_marking_refs : [];
    const order = { CLEAR: 0, GREEN: 1, AMBER: 2, RED: 3 };
    let best = null;
    for (const ref of refs) {
      const mapped = markingMap[ref];
      if (mapped && (!best || order[mapped] > order[best])) best = mapped;
    }
    if (best) return best;
    for (const lbl of (Array.isArray(obj.labels) ? obj.labels : [])) {
      if (String(lbl).toLowerCase().startsWith('tlp:')) {
        const t = normalizeTlpValue(lbl);
        if (t) return t;
      }
    }
    if (obj.x_tlp) {
      const t = normalizeTlpValue(obj.x_tlp);
      if (t) return t;
    }
    return 'CLEAR';
  }

  function parseStixIndicatorPattern(pattern) {
    const p = String(pattern || '').trim();
    if (!p) return null;

    const rules = [
      { re: /\bipv4-addr:value\s*(?:=|LIKE)\s*['"]([^'"]+)['"]/i, type: 'ipv4', kind: 'IPv4' },
      { re: /\bipv6-addr:value\s*(?:=|LIKE)\s*['"]([^'"]+)['"]/i, type: 'ipv4', kind: 'IPv6' },
      { re: /\bdomain-name:value\s*(?:=|LIKE)\s*['"]([^'"]+)['"]/i, type: 'domain', kind: 'Dominio' },
      { re: /\burl:value\s*(?:=|LIKE)\s*['"]([^'"]+)['"]/i, type: 'url', kind: 'URL' },
      { re: /\bemail-addr:value\s*(?:=|LIKE)\s*['"]([^'"]+)['"]/i, type: 'email', kind: 'Email' },
      { re: /\bfile:hashes\.(?:['"]?(SHA-256|SHA256|SHA-1|SHA1|MD5|SHA-512|SHA512)['"]?)\s*=\s*['"]([^'"]+)['"]/i, type: 'ioc', isHash: true },
      { re: /\bfile:name\s*(?:=|LIKE)\s*['"]([^'"]+)['"]/i, type: 'document', kind: 'Archivo' }
    ];

    for (const r of rules) {
      const m = p.match(r.re);
      if (m) {
        if (r.isHash) {
          return { type: r.type, label: m[2].trim(), kind: m[1].toUpperCase() };
        }
        return { type: r.type, label: m[1].trim(), kind: r.kind };
      }
    }
    return null;
  }

  function parseStixDate(obj) {
    const raw = obj.first_seen || obj.valid_from || obj.published || obj.created || '';
    const m = String(raw).match(/^\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : '';
  }

  function parseStixRisk(obj, stixType) {
    if (typeof obj.x_risk === 'number' && Number.isFinite(obj.x_risk)) {
      return Math.max(0, Math.min(100, Math.round(obj.x_risk)));
    }
    if (typeof obj.confidence === 'number' && Number.isFinite(obj.confidence)) {
      return Math.max(0, Math.min(100, Math.round(obj.confidence)));
    }
    const defaults = {
      'threat-actor': 85,
      'intrusion-set': 85,
      'malware': 80,
      'vulnerability': 70,
      'campaign': 70,
      'attack-pattern': 65,
      'infrastructure': 60,
      'indicator': 60,
      'tool': 50,
      'ipv4-addr': 45,
      'ipv6-addr': 45,
      'domain-name': 45,
      'url': 45,
      'email-addr': 40,
      'file': 50,
      'identity': 15,
      'location': 10
    };
    return defaults[stixType] ?? 30;
  }

  function mapStixObjectToNode(obj, markingMap) {
    const st = obj.type;
    const stixId = String(obj.id || '').trim();
    if (!stixId) return null;

    let type = obj.x_grafos_type || 'custom_node';
    let label = String(obj.name || obj.value || stixId).trim();
    let subtitle = `STIX ${st}`;

    if (st === 'threat-actor' || st === 'intrusion-set') {
      type = obj.x_grafos_type || 'apt';
      subtitle = st === 'threat-actor' ? 'Actor de Amenaza (STIX)' : 'Grupo de Intrusión (STIX)';
    } else if (st === 'campaign') {
      type = obj.x_grafos_type || 'flag';
      subtitle = 'Campaña STIX';
    } else if (st === 'identity') {
      const cls = String(obj.identity_class || '').toLowerCase();
      if (!obj.x_grafos_type) {
        type = cls === 'individual' ? 'person' : (cls === 'group' ? 'group_people' : 'organization');
      }
      subtitle = cls ? `Identidad (${cls})` : 'Identidad STIX';
    } else if (st === 'malware') {
      const mTypes = Array.isArray(obj.malware_types) ? obj.malware_types.map(x => String(x).toLowerCase()) : [];
      if (!obj.x_grafos_type) {
        type = mTypes.includes('ransomware') ? 'ransomware' : 'malware';
      }
      subtitle = mTypes.length ? `Malware (${mTypes.join(', ')})` : 'Malware STIX';
    } else if (st === 'vulnerability') {
      type = obj.x_grafos_type || 'vulnerability';
      const cveRef = (obj.external_references || []).find(r => r.source_name === 'cve' || /^CVE-\d{4}-\d+/i.test(r.external_id || ''));
      if (cveRef?.external_id && !label.includes(cveRef.external_id)) {
        subtitle = cveRef.external_id;
      } else {
        subtitle = 'Vulnerabilidad STIX';
      }
    } else if (st === 'infrastructure') {
      const iTypes = Array.isArray(obj.infrastructure_types) ? obj.infrastructure_types.map(x => String(x).toLowerCase()) : [];
      if (!obj.x_grafos_type) {
        type = iTypes.includes('phishing') ? 'phishing' : 'server';
      }
      subtitle = iTypes.length ? `Infraestructura (${iTypes.join(', ')})` : 'Infraestructura STIX';
    } else if (st === 'tool') {
      type = obj.x_grafos_type || 'custom_node';
      const tTypes = Array.isArray(obj.tool_types) ? obj.tool_types : [];
      subtitle = tTypes.length ? `Herramienta (${tTypes.join(', ')})` : 'Herramienta STIX';
    } else if (st === 'attack-pattern') {
      const lowerName = label.toLowerCase();
      if (!obj.x_grafos_type) {
        type = lowerName.includes('phish') ? 'phishing' : 'ioc';
      }
      const mitreRef = (obj.external_references || []).find(r => /^T\d{4}/.test(r.external_id || ''));
      subtitle = mitreRef?.external_id ? `ATT&CK ${mitreRef.external_id}` : 'Patrón de Ataque STIX';
    } else if (st === 'location') {
      if (!obj.x_grafos_type) {
        type = (obj.country && !obj.city && obj.latitude === undefined) ? 'country' : 'location';
      }
      label = String(obj.name || obj.city || obj.country || obj.region || stixId).trim();
      if (obj.latitude !== undefined && obj.longitude !== undefined) {
        subtitle = `${obj.latitude}, ${obj.longitude}`;
      } else {
        subtitle = [obj.city, obj.region, obj.country].filter(Boolean).join(', ') || 'Ubicación STIX';
      }
    } else if (st === 'ipv4-addr' || st === 'ipv6-addr') {
      type = obj.x_grafos_type || 'ipv4';
      label = String(obj.value || obj.name || stixId).trim();
      subtitle = st === 'ipv6-addr' ? 'IPv6 (STIX)' : 'IPv4 (STIX)';
    } else if (st === 'domain-name') {
      type = obj.x_grafos_type || 'domain';
      label = String(obj.value || obj.name || stixId).trim();
      subtitle = 'Dominio (STIX)';
    } else if (st === 'url') {
      type = obj.x_grafos_type || 'url';
      label = String(obj.value || obj.name || stixId).trim();
      subtitle = 'URL (STIX)';
    } else if (st === 'email-addr') {
      type = obj.x_grafos_type || 'email';
      label = String(obj.value || obj.name || stixId).trim();
      subtitle = obj.display_name ? `${obj.display_name} · Email` : 'Email (STIX)';
    } else if (st === 'file') {
      const hashes = obj.hashes && typeof obj.hashes === 'object' ? obj.hashes : {};
      const hashVal = hashes['SHA-256'] || hashes['SHA-1'] || hashes['MD5'] || '';
      type = obj.x_grafos_type || (obj.name ? 'document' : 'ioc');
      label = String(obj.name || hashVal || stixId).trim();
      subtitle = hashVal ? `SHA/Hash: ${hashVal.slice(0, 18)}…` : 'Archivo (STIX)';
    } else if (st === 'indicator') {
      const parsed = parseStixIndicatorPattern(obj.pattern);
      if (parsed) {
        type = obj.x_grafos_type || parsed.type;
        label = parsed.label;
        subtitle = (obj.name && obj.name !== parsed.label)
          ? `${obj.name} (${parsed.kind})`
          : `Indicador STIX (${parsed.kind})`;
      } else {
        type = obj.x_grafos_type || 'ioc';
        label = String(obj.name || obj.pattern || stixId).trim();
        subtitle = 'Indicador STIX';
      }
    }

    const noteParts = [];
    if (obj.description) noteParts.push(String(obj.description).trim());
    if (Array.isArray(obj.aliases) && obj.aliases.length) noteParts.push(`Alias: ${obj.aliases.join(', ')}`);
    if (obj.pattern) noteParts.push(`Patrón STIX: ${obj.pattern}`);
    if (Array.isArray(obj.kill_chain_phases) && obj.kill_chain_phases.length) {
      noteParts.push(`Kill Chain: ${obj.kill_chain_phases.map(k => k.phase_name).filter(Boolean).join(', ')}`);
    }
    if (Array.isArray(obj.external_references) && obj.external_references.length) {
      const refs = obj.external_references.map(r => r.url || r.external_id || r.source_name).filter(Boolean);
      if (refs.length) noteParts.push(`Referencias: ${refs.join(' · ')}`);
    }

    return {
      stixId,
      type,
      label,
      subtitle,
      notes: noteParts.join('\n'),
      eventDate: parseStixDate(obj),
      tlp: resolveStixTlp(obj, markingMap),
      risk: parseStixRisk(obj, st)
    };
  }

  function parseStixBundle(jsonInput) {
    let bundle = jsonInput;
    if (typeof jsonInput === 'string') {
      const trimmed = jsonInput.trim();
      if (!trimmed) throw new Error('El contenido STIX 2.1 está vacío.');
      try {
        bundle = JSON.parse(trimmed);
      } catch (e) {
        throw new Error(`JSON de STIX 2.1 inválido: ${e.message}`);
      }
    }
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
      throw new Error('El bundle STIX 2.1 debe ser un objeto JSON válido.');
    }
    if (bundle.type !== 'bundle' || !Array.isArray(bundle.objects)) {
      throw new Error('El documento no es un STIX 2.1 Bundle válido (requiere type: "bundle" y un arreglo objects[]).');
    }

    const markingMap = { ...STANDARD_STIX_TLP };
    bundle.objects.forEach(obj => {
      if (!obj || typeof obj !== 'object' || obj.type !== 'marking-definition' || !obj.id) return;
      const tlpRaw = obj.definition?.tlp || obj.name || '';
      const norm = normalizeTlpValue(tlpRaw);
      if (norm) markingMap[obj.id] = norm;
    });

    const nodes = [];
    const relationships = [];

    bundle.objects.forEach(obj => {
      if (!obj || typeof obj !== 'object') return;
      if (obj.type === 'relationship') {
        if (obj.source_ref && obj.target_ref) {
          relationships.push({
            sourceStixId: String(obj.source_ref),
            targetStixId: String(obj.target_ref),
            label: String(obj.relationship_type || 'related-to'),
            notes: String(obj.description || '')
          });
        }
        return;
      }
      if (STIX_SDO_TYPES.has(obj.type)) {
        const mapped = mapStixObjectToNode(obj, markingMap);
        if (mapped) nodes.push(mapped);
      }
    });

    return { nodes, relationships };
  }

  // 8. Offline OSINT Dork Query Builder
  function buildDorksForNodes(nodes) {
    if (!Array.isArray(nodes) || nodes.length === 0) return [];
    const dorks = [];
    const pushDork = (nodeLabel, platform, query, url) => {
      if (!query || !url) return;
      dorks.push({ nodeLabel, platform, query, url });
    };
    const enc = encodeURIComponent;

    nodes.forEach(node => {
      if (!node) return;
      const nodeLabel = String(node.label || '').trim();
      if (!nodeLabel) return;
      const cleanVal = refangText(nodeLabel).trim();
      const type = String(node.type || '');

      if (type === 'domain' || type === 'subdomain' || type === 'website' || type === 'url') {
        let host = cleanVal.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].trim();
        if (!host) return;
        const gQ1 = `site:${host}`;
        const gQ2 = `site:${host} (inurl:admin OR inurl:login OR filetype:pdf OR filetype:env OR filetype:sql)`;
        pushDork(nodeLabel, 'Google', gQ1, `https://www.google.com/search?q=${enc(gQ1)}`);
        pushDork(nodeLabel, 'Google', gQ2, `https://www.google.com/search?q=${enc(gQ2)}`);

        const shQ = `hostname:"${host}"`;
        pushDork(nodeLabel, 'Shodan', shQ, `https://www.shodan.io/search?query=${enc(shQ)}`);

        const ceQ = `services.tls.certificates.leaf_data.names: "${host}"`;
        pushDork(nodeLabel, 'Censys', ceQ, `https://search.censys.io/search?resource=hosts&q=${enc(ceQ)}`);

        const ghQ = `"${host}"`;
        pushDork(nodeLabel, 'GitHub', ghQ, `https://github.com/search?q=${enc(ghQ)}&type=code`);

        const crtQ = type === 'domain' ? `%.${host}` : host;
        pushDork(nodeLabel, 'crt.sh', crtQ, `https://crt.sh/?q=${enc(crtQ)}`);

        const wbTarget = type === 'url' && /^https?:\/\//i.test(cleanVal) ? cleanVal : `${host}/*`;
        pushDork(nodeLabel, 'Wayback', wbTarget, `https://web.archive.org/web/*/${encodeURI(wbTarget)}`);
      } else if (type === 'ipv4') {
        const ip = cleanVal.split('/')[0].trim();
        if (!ip) return;
        pushDork(nodeLabel, 'Google', `"${ip}"`, `https://www.google.com/search?q=${enc(`"${ip}"`)}`);
        pushDork(nodeLabel, 'Shodan', `ip:${ip}`, `https://www.shodan.io/search?query=${enc(`ip:${ip}`)}`);
        pushDork(nodeLabel, 'Censys', `ip: ${ip}`, `https://search.censys.io/search?resource=hosts&q=${enc(`ip: ${ip}`)}`);
        pushDork(nodeLabel, 'GitHub', `"${ip}"`, `https://github.com/search?q=${enc(`"${ip}"`)}&type=code`);
        pushDork(nodeLabel, 'Wayback', `${ip}/*`, `https://web.archive.org/web/*/${encodeURI(`${ip}/*`)}`);
      } else if (type === 'email') {
        pushDork(nodeLabel, 'Google', `"${cleanVal}"`, `https://www.google.com/search?q=${enc(`"${cleanVal}"`)}`);
        pushDork(nodeLabel, 'GitHub', `"${cleanVal}"`, `https://github.com/search?q=${enc(`"${cleanVal}"`)}&type=code`);
        pushDork(nodeLabel, 'Shodan', `"${cleanVal}"`, `https://www.shodan.io/search?query=${enc(`"${cleanVal}"`)}`);
        const ceQ = `services.tls.certificates.leaf_data.subject.email_address: "${cleanVal}"`;
        pushDork(nodeLabel, 'Censys', ceQ, `https://search.censys.io/search?resource=certificates&q=${enc(ceQ)}`);
        pushDork(nodeLabel, 'crt.sh', cleanVal, `https://crt.sh/?q=${enc(cleanVal)}`);
      } else if (type === 'alias' || type.startsWith('social_')) {
        const handle = cleanVal.replace(/^@/, '').trim();
        if (!handle) return;
        const gQ = `"${handle}"`;
        pushDork(nodeLabel, 'Google', gQ, `https://www.google.com/search?q=${enc(gQ)}`);
        pushDork(nodeLabel, 'GitHub', handle, `https://github.com/search?q=${enc(handle)}&type=users`);
        const socialWbMap = {
          social_x: `x.com/${handle}`,
          social_telegram: `t.me/${handle}`,
          social_instagram: `instagram.com/${handle}`,
          social_tiktok: `tiktok.com/@${handle}`,
          social_github: `github.com/${handle}`,
          social_reddit: `reddit.com/user/${handle}`,
          social_youtube: `youtube.com/@${handle}`
        };
        const wbPath = node.socialData?.fields?.profile_url || socialWbMap[type];
        if (wbPath) {
          pushDork(nodeLabel, 'Wayback', wbPath, `https://web.archive.org/web/*/${encodeURI(wbPath)}`);
        }
      } else if (type === 'ssl_cert') {
        const isHexFp = /^[a-f0-9]{40,64}$/i.test(cleanVal);
        pushDork(nodeLabel, 'crt.sh', cleanVal, `https://crt.sh/?q=${enc(cleanVal)}`);
        const shQ = isHexFp ? `ssl.cert.fingerprint:${cleanVal}` : `ssl:"${cleanVal}"`;
        pushDork(nodeLabel, 'Shodan', shQ, `https://www.shodan.io/search?query=${enc(shQ)}`);
        const ceQ = isHexFp ? cleanVal : `parsed.subject_dn: "${cleanVal}"`;
        pushDork(nodeLabel, 'Censys', ceQ, `https://search.censys.io/search?resource=certificates&q=${enc(ceQ)}`);
        pushDork(nodeLabel, 'Google', `"${cleanVal}"`, `https://www.google.com/search?q=${enc(`"${cleanVal}"`)}`);
      } else if (type === 'person') {
        const gQ1 = `"${cleanVal}"`;
        const gQ2 = `"${cleanVal}" (site:linkedin.com OR filetype:pdf OR "@")`;
        pushDork(nodeLabel, 'Google', gQ1, `https://www.google.com/search?q=${enc(gQ1)}`);
        pushDork(nodeLabel, 'Google', gQ2, `https://www.google.com/search?q=${enc(gQ2)}`);
        pushDork(nodeLabel, 'GitHub', gQ1, `https://github.com/search?q=${enc(gQ1)}`);
      } else if (type === 'crypto_wallet') {
        const q = `"${cleanVal}"`;
        pushDork(nodeLabel, 'Google', q, `https://www.google.com/search?q=${enc(q)}`);
        pushDork(nodeLabel, 'GitHub', q, `https://github.com/search?q=${enc(q)}&type=code`);
        pushDork(nodeLabel, 'Shodan', q, `https://www.shodan.io/search?query=${enc(q)}`);
      }
    });

    return dorks;
  }

  window.Grafos.OsintTools = {
    computeSha256FromBuffer,
    computeSha256FromDataUrl,
    extractJpegExif,
    refangText,
    defangText,
    extractIoCs,
    parseDelimited,
    decodeDiscordSnowflake,
    calcCidr,
    convertTimestamp,
    encodeDecode,
    parseCoordsPair,
    extractGeoFeatures,
    buildGeoJSON,
    buildKML,
    parseStixBundle,
    buildDorksForNodes
  };
})();
