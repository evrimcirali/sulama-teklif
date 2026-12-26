/* Claude artifact arayüzünün (claude.use) Firebase karşılığı.
   Uygulamanın geri kalanı aynı kodla çalışır; burada giriş, veritabanı,
   indirme, yapay zeka ve kurulum işleri Firebase / tarayıcı ile yapılır. */
(function () {
  'use strict';
  const cfg = window.FIREBASE_CONFIG;
  const $ = id => document.getElementById(id);
  if (!cfg || !cfg.apiKey || String(cfg.apiKey).startsWith('BURAYA')) {
    document.addEventListener('DOMContentLoaded', () => { const g = $('gate'); if (g) { g.classList.remove('hide'); $('gForm').classList.add('hide'); $('gMsg').textContent = 'Firebase ayarları henüz girilmedi (firebase-config.js).'; } });
    window.claude = { use: async () => null };
    return;
  }
  firebase.initializeApp(cfg);
  const auth = firebase.auth();
  const fs = firebase.firestore();
  if (String(cfg.projectId).startsWith('demo-') && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { auth.useEmulator('http://127.0.0.1:9099'); fs.useEmulator('127.0.0.1', 8080); window.__EMU = true; }
  fs.enablePersistence({ synchronizeTabs: true }).catch(() => {});
  auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});

  let ME = null, ADMIN = false, PROFILE = null, readyRes;
  const ready = new Promise(r => (readyRes = r));
  let started = false;

  function gate(show, msg) {
    const g = $('gate'); if (!g) return;
    g.classList.toggle('hide', !show);
    if (msg != null) $('gMsg').textContent = msg;
  }
  window.addEventListener('DOMContentLoaded', () => {
    const f = $('gForm');
    if (f) f.addEventListener('submit', async e => {
      e.preventDefault();
      const em = $('gEmail').value.trim(), pw = $('gPass').value;
      if (!em || !pw) { $('gMsg').textContent = 'E-posta ve şifre girin.'; return; }
      $('gBtn').disabled = true; $('gMsg').textContent = 'Giriş yapılıyor…';
      try { await auth.signInWithEmailAndPassword(em, pw); }
      catch (err) {
        const c = err.code || '';
        $('gMsg').textContent = /invalid|wrong|not-found|credential/.test(c) ? 'E-posta ya da şifre hatalı.' : c === 'auth/too-many-requests' ? 'Çok fazla deneme yapıldı, biraz sonra tekrar deneyin.' : 'Giriş yapılamadı: ' + (c || err.message);
      } finally { $('gBtn').disabled = false; }
    });
    const fg = $('gForgot');
    if (fg) fg.addEventListener('click', async () => {
      const em = $('gEmail').value.trim();
      if (!em) { $('gMsg').textContent = 'Önce e-posta adresinizi yazın.'; return; }
      try { await auth.sendPasswordResetEmail(em); $('gMsg').textContent = 'Şifre yenileme bağlantısı e-postanıza gönderildi.'; }
      catch (err) { $('gMsg').textContent = 'Gönderilemedi: ' + (err.code || err.message); }
    });
    // İlk kurulum: henüz yönetici yoksa giriş ekranında "Yönetici hesabı oluştur" görünür.
    fs.doc('config/admin').get().then(a => {
      if (a.exists) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sm'; b.style.marginTop = '10px'; b.textContent = 'İlk kurulum: bu e-posta ve şifreyle yönetici hesabı oluştur';
      $('gForm').appendChild(b);
      b.addEventListener('click', async () => {
        const em = $('gEmail').value.trim(), pw = $('gPass').value;
        if (!em || pw.length < 6) { $('gMsg').textContent = 'E-posta ve en az 6 karakterli şifre girin.'; return; }
        b.disabled = true; $('gMsg').textContent = 'Hesap oluşturuluyor…';
        try { await auth.createUserWithEmailAndPassword(em, pw); b.remove(); }
        catch (err) { $('gMsg').textContent = err.code === 'auth/email-already-in-use' ? 'Bu e-posta ile hesap zaten var; Giriş yap\'a basın.' : 'Oluşturulamadı: ' + (err.code || err.message); b.disabled = false; }
      });
    }).catch(() => {});
    const lo = $('logoutBtn');
    if (lo) lo.addEventListener('click', async () => { try { localStorage.removeItem('teklifTaslak'); } catch (e) {} try { await auth.signOut(); } catch (e) {} location.reload(); });
  });

  auth.onAuthStateChanged(async u => {
    if (!u) { if (started) location.reload(); gate(true); return; }
    try {
      // İlk giren kişi yönetici olur (yalnız bir kez, kurallar ikinci kez izin vermez).
      const aRef = fs.doc('config/admin');
      let a = await aRef.get().catch(() => null);
      if (a && !a.exists) {
        try { await aRef.set({ uid: u.uid, kurulus: Date.now() }); a = await aRef.get(); } catch (e) {}
      }
      ADMIN = !!(a && a.exists && a.data().uid === u.uid);
      const pRef = fs.doc('users/' + u.uid);
      let p = await pRef.get().catch(() => null);
      if (ADMIN && (!p || !p.exists)) {
        await pRef.set({ ad: u.email.split('@')[0], email: u.email, rol: 'admin', aktif: true, olusturma: Date.now() });
        p = await pRef.get();
      }
      PROFILE = p && p.exists ? p.data() : null;
      if (!ADMIN && PROFILE && PROFILE.rol === 'musteri' && PROFILE.aktif !== false) { location.replace('siparis.html'); return; }
      if (!ADMIN && (!PROFILE || PROFILE.aktif === false)) {
        gate(true, 'Bu hesap programa tanımlı değil ya da kapatılmış. Yöneticinize başvurun.');
        await auth.signOut().catch(() => {});
        return;
      }
      try { if (localStorage.getItem('sonKullanici') !== u.uid) { const had = localStorage.getItem('sonKullanici'); localStorage.removeItem('teklifTaslak'); localStorage.setItem('sonKullanici', u.uid); if (had) { location.reload(); return; } } } catch (e) {}
      ME = u.uid; started = true;
      const who = $('whoami'); if (who) who.textContent = (PROFILE && PROFILE.ad) || u.email;
      gate(false, '');
      readyRes();
    } catch (err) {
      gate(true, 'Bağlantı hatası: ' + (err.code || err.message));
    }
  });

  /* ---- Ürünler: 16 parçalı belgede saklanır (okuma kotasını korumak için) ---- */
  const NCH = 16, FP = firebase.firestore.FieldPath, FV = firebase.firestore.FieldValue;
  const chunkOf = id => { let x = 0; for (const c of String(id)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % NCH; };
  const chunkRef = n => fs.doc('katalog/p' + String(n).padStart(2, '0'));
  let queue = [], timer = null, flushing = null;
  function onErr(e) { const s = $('status'); if (s) { s.textContent = 'Kaydedilemedi: ' + (e.code || e.message); s.classList.remove('hide'); } }
  function schedule() { if (!timer) timer = setTimeout(flush, queue.length > 300 ? 0 : 300); }
  async function flush() {
    timer = null; if (flushing) { await flushing; }
    const ops = queue.splice(0, 450); if (!ops.length) return;
    const b = fs.batch();
    for (const o of ops) {
      const ref = chunkRef(chunkOf(o.id));
      if (o.t === 'del') b.set(ref, { p: { [o.id]: FV.delete() } }, { merge: true });
      else if (o.t === 'set') b.set(ref, { p: { [o.id]: o.d } }, { mergeFields: [new FP('p', o.id)] });
      else b.set(ref, { p: { [o.id]: o.d } }, { mergeFields: Object.keys(o.d).map(k => new FP('p', o.id, k)) });
    }
    flushing = b.commit().catch(onErr).finally(() => { flushing = null; });
    await flushing;
    if (queue.length) schedule();
  }
  window.addEventListener('beforeunload', e => { if (queue.length || flushing) { e.preventDefault(); e.returnValue = ''; } });
  const clean = d => JSON.parse(JSON.stringify(d));
  const prodDoc = id => ({
    id,
    async get() { const s = await chunkRef(chunkOf(id)).get(); const v = s.exists ? (s.data().p || {})[id] : undefined; return { id, exists: v !== undefined, data: () => v }; },
    set(d) { queue.push({ t: 'set', id, d: clean(d) }); schedule(); return Promise.resolve(); },
    update(d) { queue.push({ t: 'upd', id, d: clean(d) }); schedule(); return Promise.resolve(); },
    delete() { queue.push({ t: 'del', id }); schedule(); return Promise.resolve(); }
  });
  const prodColl = {
    onSnapshot(next, err) {
      return fs.collection('katalog').onSnapshot(s => {
        const docs = [];
        s.docs.forEach(c => { const p = c.data().p || {}; for (const id in p) docs.push({ id, exists: true, data: () => p[id] }); });
        next({ docs, size: docs.length, empty: !docs.length, metadata: s.metadata });
      }, err);
    },
    async get() { const s = await fs.collection('katalog').get(); const docs = []; s.docs.forEach(c => { const p = c.data().p || {}; for (const id in p) docs.push({ id, exists: true, data: () => p[id] }); }); return { docs, size: docs.length }; }
  };
  async function flushAll() { for (let i = 0; i < 50 && (queue.length || flushing || timer); i++) { if (timer) { clearTimeout(timer); timer = null; } if (flushing) await flushing; else await flush(); } }
  const db = {
    flush: flushAll,
    collection: path => path === 'products' ? prodColl : fs.collection(path),
    doc: path => path.startsWith('products/') ? prodDoc(path.slice(9)) : fs.doc(path),
    flush: async () => { while (queue.length || flushing) { await flush(); } },
    raw: fs
  };

  /* ---- Kullanıcı ---- */
  const user = {
    id: async () => ME,
    canEdit: async () => ADMIN,
    profile: () => PROFILE,
    async profiles(ids) {
      const out = {};
      await Promise.all(ids.map(async i => { try { const s = await fs.doc('users/' + i).get(); if (s.exists) out[i] = { name: s.data().ad || s.data().email || '' }; } catch (e) {} }));
      return out;
    }
  };

  /* ---- İndirme: telefonda PDF doğrudan paylaşılır (WhatsApp) ---- */
  const MIME = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', json: 'application/json' };
  const downloads = {
    async save({ filename, data }) {
      const ext = String(filename).split('.').pop().toLowerCase();
      const blob = data instanceof Blob ? data : new Blob([data], { type: MIME[ext] || 'application/octet-stream' });
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (mobile && ext === 'pdf' && navigator.canShare) {
        const file = new File([blob], filename, { type: blob.type });
        if (navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: filename }); return; }
          catch (e) { if (e && e.name === 'AbortError') { const x = new Error('declined'); x.code = 'declined'; throw x; } }
        }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
  };

  /* ---- Yapay zeka okuma: Anthropic API (anahtarı yönetici Ayarlar'dan girer) ---- */
  let AIKEY = null, AIMODEL = 'claude-opus-5-5';
  async function aiKey() {
    if (AIKEY) return AIKEY;
    try { const s = await fs.doc('gizli/ai').get(); if (s.exists) { AIKEY = s.data().key || null; AIMODEL = s.data().model || AIMODEL; } } catch (e) {}
    return AIKEY;
  }
  const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
  function parseJson(t) {
    t = String(t || '').replace(/```(?:json)?/g, '');
    const i = t.indexOf('{'), j = t.lastIndexOf('}');
    if (i < 0 || j < i) throw Object.assign(new Error('Yanıtta JSON bulunamadı'), { code: 'bad_json' });
    return JSON.parse(t.slice(i, j + 1));
  }
  const sample = {
    async json(prompt, opts) {
      opts = opts || {};
      const key = await aiKey();
      if (!key) throw Object.assign(new Error('Yapay zeka anahtarı girilmemiş (Kur ve ayarlar).'), { code: 'no_key' });
      const content = [];
      for (const im of opts.images || []) {
        const blob = im instanceof Blob ? im : (im && im.blob) || im;
        content.push({ type: 'image', source: { type: 'base64', media_type: blob.type || 'image/jpeg', data: await b64(blob) } });
      }
      content.push({ type: 'text', text: prompt + '\n\nYanıtı yalnız geçerli JSON olarak ver, başka açıklama yazma.' });
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: opts.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: AIMODEL, max_tokens: 16000, output_config: { effort: opts.modelTier === 'complex' ? 'medium' : 'low' }, messages: [{ role: 'user', content }] })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || ('HTTP ' + r.status)), { code: r.status === 401 ? 'bad_key' : r.status === 429 ? 'rate_limited' : 'api_' + r.status });
      if (j.stop_reason === 'refusal') throw Object.assign(new Error('Model bu isteği reddetti'), { code: 'refusal' });
      const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      return parseJson(text);
    }
  };

  /* ---- Kurulum (PWA) ---- */
  let deferred = null; const instWait = [];
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; instWait.splice(0).forEach(f => f()); });
  const desktop = {
    install: {
      async state() {
        if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return 'installed';
        if (!deferred) await new Promise(r => { instWait.push(r); setTimeout(r, 4000); });
        return deferred ? 'available' : 'unavailable';
      },
      async request() { if (!deferred) return 'unavailable'; deferred.prompt(); const c = await deferred.userChoice; deferred = null; return c.outcome === 'accepted' ? 'installed' : 'declined'; },
      async open() { return this.request(); }
    }
  };
  if ('serviceWorker' in navigator) {
    const hadCtl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadCtl || document.getElementById('yeniSurum')) return;
      const b = document.createElement('div'); b.id = 'yeniSurum';
      b.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:60;background:#111;color:#fff;padding:10px 14px;border-radius:12px;font-size:14px;display:flex;gap:10px;align-items:center;box-shadow:0 4px 16px rgba(0,0,0,.3)';
      b.innerHTML = 'Programın yeni sürümü hazır. <button style="background:#ff4f00;color:#fff;border:0;border-radius:8px;padding:6px 10px;font-weight:600">Yenile</button>';
      b.querySelector('button').onclick = () => location.reload();
      document.body.appendChild(b);
    });
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(r => { r.update().catch(() => {}); setInterval(() => r.update().catch(() => {}), 30 * 60 * 1000); }).catch(() => {}));
  }

  window.claude = {
    async use(name) {
      if (name === 'downloads') return downloads;
      if (name === 'desktop') return desktop;
      await ready;
      if (name === 'db') return db;
      if (name === 'user') return user;
      if (name === 'sample') return (await aiKey()) ? sample : null;
      return null;
    }
  };
  window.FB = { auth, fs, db, cfg, isAdmin: () => ADMIN, me: () => ME, ready, setAiKey: (k, m) => { AIKEY = k || null; if (m) AIMODEL = m; } };
})();
