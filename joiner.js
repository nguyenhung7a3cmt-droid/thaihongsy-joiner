(() => {
  const P = window.PSJ, $ = (id) => document.getElementById(id);
  const form = $('form'), input = $('link'), joinBtn = $('join'), status = $('status'), list = $('list'), toastEl = $('toast');
  let renamingId = null, freshId = null, lastAuto = null, autoTimer = 0, autoSeq = 0, toastTimer = 0;
  const DOTS = '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="10" cy="3.5" r="2"/><circle cx="10" cy="10" r="2"/><circle cx="10" cy="16.5" r="2"/></svg>';

  const say = (t, k = '') => { status.textContent = t; status.dataset.kind = k; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function toast(text, action) {
    clearTimeout(toastTimer);
    toastEl.replaceChildren(el('span', '', text));
    if (action) {
      const b = el('button', '', action.label); b.type = 'button';
      b.onclick = () => { action.run(); toastEl.classList.remove('show'); };
      toastEl.append(b);
    }
    toastEl.classList.add('show');
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), action ? 6000 : 2600);
  }

  // Resolve chạy ngay phía client — site tĩnh không cần /api/resolve nữa
  function resolve(link) {
    const bad = () => Promise.reject(new Error('Link chưa đúng. Hãy kiểm tra lại.'));
    if (typeof link !== 'string' || link.length > 2048) return bad();
    let u;
    try { u = new URL(link.trim()); } catch { return bad(); }
    if (!/(^|\.)roblox\.com$/i.test(u.hostname)) return bad();
    const code = u.searchParams.get('privateServerLinkCode');
    if (code && /^[\w-]{1,200}$/.test(code)) {
      const m = u.pathname.match(/\/games\/(\d{1,20})/);
      if (m) return Promise.resolve({ ok: true, mode: 'private', placeId: m[1], code });
    }
    const sCode = u.searchParams.get('code');
    if (sCode && /^[\w-]{1,200}$/.test(sCode) && /\/share\/?$/i.test(u.pathname)) {
      const type = u.searchParams.get('type') || 'Server';
      if (/^[A-Za-z]{1,20}$/.test(type)) return Promise.resolve({ ok: true, mode: 'share', code: sCode, type });
    }
    return bad();
  }

  const closeMenus = () => {
    list.querySelectorAll('.menu').forEach((m) => (m.hidden = true));
    list.querySelectorAll('.dots').forEach((d) => d.setAttribute('aria-expanded', 'false'));
  };

  function buildItem(s) {
    const li = el('li', 'item' + (s.id === freshId ? ' fresh' : ''));
    if (s.id === renamingId) {
      const f = el('form', 'rename'), inp = el('input', 'field'), ok = el('button', 'mini', 'Lưu');
      inp.value = s.name; inp.maxLength = 40; inp.setAttribute('aria-label', 'Tên mới của server'); ok.type = 'submit';
      let done = false;
      const finish = (commit) => {
        if (done) return; done = true;
        if (commit && P.rename(s.id, inp.value)) toast('Đã đổi tên');
        renamingId = null; render();
      };
      f.onsubmit = (e) => { e.preventDefault(); finish(true); };
      inp.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); finish(false); } };
      inp.onblur = () => setTimeout(() => finish(true), 120);
      f.append(inp, ok); li.append(f);
      return li;
    }
    const main = el('button', 'item-main'); main.type = 'button';
    main.append(el('span', 'item-name', s.name), el('span', 'item-meta', P.meta(s)));
    main.onclick = () => { P.openRoblox(P.buildDeepLink(s)); toast(`Đang mở “${s.name}”…`); };

    const dots = el('button', 'dots'); dots.type = 'button'; dots.innerHTML = DOTS;
    dots.setAttribute('aria-label', `Tùy chọn cho ${s.name}`); dots.setAttribute('aria-haspopup', 'menu'); dots.setAttribute('aria-expanded', 'false');
    const menu = el('div', 'menu'); menu.hidden = true; menu.setAttribute('role', 'menu');
    [['rename', 'Đổi tên'], ['share', 'Chia sẻ'], ['delete', 'Xóa']].forEach(([a, label]) => {
      const b = el('button', a === 'delete' ? 'danger' : '', label); b.type = 'button'; b.dataset.act = a; b.setAttribute('role', 'menuitem'); menu.append(b);
    });
    dots.onclick = (e) => {
      e.stopPropagation();
      const open = menu.hidden; closeMenus();
      if (open) { menu.hidden = false; dots.setAttribute('aria-expanded', 'true'); menu.firstChild.focus(); }
    };
    menu.onclick = (e) => { const b = e.target.closest('[data-act]'); if (b) { e.stopPropagation(); closeMenus(); act(b.dataset.act, s); } };
    li.append(main, dots, menu);
    return li;
  }

  async function act(kind, s) {
    if (kind === 'rename') { renamingId = s.id; render(); }
    else if (kind === 'share') {
      const url = P.shareUrl(s);
      if (await P.copyText(url)) toast('Đã sao chép link fastjoin'); else window.prompt('Sao chép link fastjoin này:', url);
    } else if (kind === 'delete') {
      const r = P.remove(s.id); render();
      if (r) toast(`Đã xóa “${s.name}”`, { label: 'Hoàn tác', run: () => { P.restore(r.server, r.index); render(); } });
    }
  }

  function render() {
    const servers = P.load();
    $('count').textContent = servers.length;
    $('empty').hidden = servers.length > 0;
    list.replaceChildren(...servers.map(buildItem));
    const ri = list.querySelector('.rename input'); if (ri) { ri.focus(); ri.select(); }
  }
  const saveAndShow = (data) => {
    const r = P.add(data); freshId = r.existed ? null : r.server.id; render(); freshId = null; return r;
  };

  document.addEventListener('click', closeMenus);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

  // Lưu ngay sau khi nhập/dán link (im lặng nếu link chưa hợp lệ)
  input.addEventListener('input', () => {
    clearTimeout(autoTimer);
    const link = input.value.trim();
    if (!/roblox\.com/i.test(link) || link === lastAuto) return;
    const seq = ++autoSeq;
    autoTimer = setTimeout(async () => {
      try {
        const data = await resolve(link);
        if (seq !== autoSeq) return;
        const { server, existed } = saveAndShow(data); lastAuto = link;
        say(existed ? `Server này đã có trong danh sách với tên “${server.name}”.` : `Đã lưu “${server.name}” vào danh sách. Bấm Vào game để mở.`, 'ok');
      } catch {}
    }, 500);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const link = input.value.trim();
    if (!link) { say('Bạn chưa dán link. Hãy dán link private server vào ô phía trên.', 'error'); input.focus(); return; }
    joinBtn.disabled = true; say('Đang kiểm tra link…');
    try {
      const { server, existed } = saveAndShow(await resolve(link));
      input.value = ''; lastAuto = null;
      say(existed ? `Đang mở “${server.name}”…` : `Đã lưu “${server.name}”. Đang mở Roblox…`, 'ok');
      P.openRoblox(P.buildDeepLink(server));
    } catch (err) {
      say(err.name === 'TypeError' ? 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' : err.message, 'error');
    } finally { joinBtn.disabled = false; }
  });

const pasteInput = document.getElementById('link');
const pasteButton = document.getElementById('pasteButton');

async function pasteClipboardToInput() {

    try {
        // Check if the Clipboard API is supported by the browser
        if (!navigator.clipboard || !navigator.clipboard.readText) {
            alert('Your browser does not support the Clipboard API.');
            return;
        }

        const permissionStatus = await navigator.permissions.query({ name: 'clipboard-read' });

        if (permissionStatus.state === 'granted' || permissionStatus.state === 'prompt') {
            const clipboardText = await navigator.clipboard.readText();
            if (clipboardText) {
                pasteInput.value = clipboardText;
            } else {
                alert('No text found on the clipboard.');
            }
        } else if (permissionStatus.state === 'denied') {
            // Permission was denied by the user
            alert('Permission to read clipboard denied. Please grant permission in your browser settings.');
        }
    } catch (error) {
        // Catch any errors during the clipboard read operation
        if (error.name === 'NotAllowedError') {
            alert('Permission to read clipboard was denied or not granted. Please click the button again and allow access if prompted.');
        } else if (error.name === 'SecurityError') {
            alert('Clipboard access is restricted in this context (e.g., not served over HTTPS or in an iframe without proper permissions).');
        } else {
            alert(`An unexpected error occurred: ${error.message}`);
        }
    }
}

// usage
// Add event listener to the paste button
pasteButton.addEventListener('click', pasteClipboardToInput);
  render();
})();

/* ---------- free mode: keo tha card / chu, luu vi tri ---------- */
function initFreeMode() {
  const KEY = 'thsFreePos';
  const els = () => Array.from(document.querySelectorAll('[data-move]')).filter(el => el.dataset.move !== 'freetools');

  function pin(el, l, t) {
    const r = el.getBoundingClientRect();
    const p = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
    el.style.position = 'absolute';
    el.style.margin = '0';
    el.style.left = (l !== undefined ? l : r.left - p.left) + 'px';
    el.style.top = (t !== undefined ? t : r.top - p.top) + 'px';
    el.style.width = r.width + 'px';
  }

  function applySaved() {
    let map = {};
    try { map = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return; }
    els().forEach(el => {
      const k = el.dataset.move;
      if (map[k]) pin(el, map[k].l, map[k].t);
    });
  }

  let dragging = null;
  function onDown(ev) {
    const el = ev.target.closest('[data-move]');
    if (!el || !document.body.classList.contains('free') || el.dataset.move === 'freetools') return;
    ev.preventDefault();
    const r = el.getBoundingClientRect();
    dragging = { el, dx: ev.clientX - r.left, dy: ev.clientY - r.top, moved: false, sx: ev.clientX, sy: ev.clientY };
    el.style.cursor = 'grabbing';
  }
  function onMove(ev) {
    if (!dragging) return;
    const { el, dx, dy, sx, sy } = dragging;
    if (!dragging.moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 4) dragging.moved = true;
    if (!dragging.moved) return;
    const p = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
    el.style.left = (ev.clientX - p.left - dx) + 'px';
    el.style.top = (ev.clientY - p.top - dy) + 'px';
  }
  function onUp() {
    if (!dragging) return;
    const { el, moved } = dragging;
    el.style.cursor = '';
    if (moved) {
      const map = JSON.parse(localStorage.getItem(KEY) || '{}');
      map[el.dataset.move] = { l: parseFloat(el.style.left), t: parseFloat(el.style.top) };
      localStorage.setItem(KEY, JSON.stringify(map));
      // chan click toi' duoc sau khi keo
      el.addEventListener('click', stopClickOnce, true);
    }
    dragging = null;
  }
  function stopClickOnce(ev) { ev.preventDefault(); ev.stopPropagation(); ev.currentTarget.removeEventListener('click', stopClickOnce, true); }

  const body = document.body;
  const btn = document.getElementById('freeToggle');
  function setFree(on) {
    body.classList.toggle('free', on);
    if (on) {
      els().forEach(el => pin(el));
      btn.textContent = '✓ Xong';
      btn.classList.add('on');
    } else {
      btn.textContent = '✥ Dời card';
      btn.classList.remove('on');
    }
  }
  btn.addEventListener('click', () => setFree(!body.classList.contains('free')));
  document.getElementById('freeReset').addEventListener('click', () => {
    localStorage.removeItem(KEY);
    location.reload();
  });
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointermove', onMove, true);
  document.addEventListener('pointerup', onUp, true);

  // phím M = bật/tắt nhanh
  // phim M da tat — free mode chi mo qua nút (dang an .freetools)


  applySaved();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initFreeMode);
else initFreeMode();
