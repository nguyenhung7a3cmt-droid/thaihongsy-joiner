(() => {
  const KEY = 'psj:servers';
  const CODE = /^[\w-]{1,200}$/, TYPE = /^[A-Za-z]{1,20}$/, PLACE = /^\d{1,20}$/;
  const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

  // Chỉ nhận dữ liệu đúng định dạng (dùng cho cả link fastjoin do người khác gửi)
  function normalize(r) {
    if (!r) return null;
    const code = String(r.code ?? '');
    if (!CODE.test(code)) return null;
    if (r.mode === 'private' && PLACE.test(String(r.placeId))) return { mode: 'private', placeId: String(r.placeId), code };
    if (r.mode === 'share') {
      const type = r.type ? String(r.type) : 'Server';
      if (TYPE.test(type)) return { mode: 'share', code, type };
    }
    return null;
  }
  const keyOf = (r) => [r.mode, r.placeId || '', r.code, r.type || ''].join(':');
  const uid = () => (crypto.randomUUID && crypto.randomUUID()) || Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function buildDeepLink(r) {
    const c = encodeURIComponent(r.code);
    return r.mode === 'private'
      ? `roblox://placeId=${r.placeId}&linkCode=${c}`
      : `roblox://navigation/share_links?code=${c}&type=${encodeURIComponent(r.type)}`;
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      return (Array.isArray(raw) ? raw : []).map((s) => {
        const n = normalize(s);
        return n && s.id ? { ...n, id: String(s.id), name: cleanName(s.name) || 'Server', savedAt: Number(s.savedAt) || 0 } : null;
      }).filter(Boolean);
    } catch { return []; }
  }
  const save = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };

  function add(rec, name) {
    const n = normalize(rec); if (!n) return null;
    const list = load(), found = list.find((s) => keyOf(s) === keyOf(n));
    if (found) return { server: found, existed: true };
    const server = { ...n, id: uid(), name: cleanName(name) || `Server ${list.length + 1}`, savedAt: Date.now() };
    list.unshift(server); save(list);
    return { server, existed: false };
  }
  function rename(id, name) {
    const list = load(), s = list.find((x) => x.id === id), n = cleanName(name);
    if (!s || !n || n === s.name) return false;
    s.name = n; save(list); return true;
  }
  function remove(id) {
    const list = load(), index = list.findIndex((x) => x.id === id);
    if (index < 0) return null;
    const [server] = list.splice(index, 1); save(list);
    return { server, index };
  }
  function restore(server, index) { const list = load(); list.splice(index, 0, server); save(list); }

  function shareUrl(s) {
    const q = new URLSearchParams({ n: s.name, m: s.mode, c: s.code });
    if (s.mode === 'private') q.set('p', s.placeId); else q.set('t', s.type);
    return `${location.origin}/fastjoin?${q}`;
  }
  function parseShare(search) {
    const q = new URLSearchParams(search);
    const rec = normalize({ mode: q.get('m'), placeId: q.get('p'), code: q.get('c'), type: q.get('t') });
    return rec && { ...rec, name: cleanName(q.get('n')) };
  }
  const meta = (s) => (s.mode === 'private' ? `Place ${s.placeId}` : 'Link chia sẻ');
  const openRoblox = (url) => { window.location.href = url; };

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch {}
    const ta = Object.assign(document.createElement('textarea'), { value: t });
    ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove(); return ok;
  }

  window.PSJ = { buildDeepLink, load, add, rename, remove, restore, shareUrl, parseShare, meta, openRoblox, copyText };
})();
