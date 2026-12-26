/* Yönetici ekranı: kullanıcılar, aktarma (yedek), yapay zeka anahtarı. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  if (!window.FB) return;
  FB.ready.then(() => {
    if (!FB.isAdmin()) return;
    const fs = FB.fs;
    /* kullanıcılar */
    let U = [];
    fs.collection('users').onSnapshot(s => { U = s.docs.map(d => ({ ...d.data(), _id: d.id })).sort((a, b) => String(a.ad).localeCompare(String(b.ad), 'tr')); draw(); }, () => {});
    function draw() {
      $('kuList').innerHTML = U.map(u => `<tr><td>${esc(u.ad)}</td><td>${esc(u.email)}</td><td>${u.rol === 'admin' ? 'Yönetici' : u.rol === 'musteri' ? 'Müşteri' : 'Pazarlamacı'}</td><td>${u.aktif === false ? '<span class="mute">Kapalı</span>' : 'Açık'}</td><td>${u.rol === 'admin' ? '' : `<button class="sm" data-tog="${esc(u._id)}">${u.aktif === false ? 'Aç' : 'Kapat'}</button> <button class="sm" data-rst="${esc(u.email)}">Şifre yenileme gönder</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="mute">Henüz kullanıcı yok.</td></tr>';
    }
    $('kuList').addEventListener('click', async e => {
      const t = e.target.closest('[data-tog]'), r = e.target.closest('[data-rst]'), m = $('kuMsg');
      if (t) { const u = U.find(x => x._id === t.dataset.tog); try { await fs.doc('users/' + u._id).update({ aktif: u.aktif === false }); m.textContent = `${u.ad}: hesap ${u.aktif === false ? 'açıldı' : 'kapatıldı'}.`; } catch (err) { m.textContent = 'Değiştirilemedi: ' + (err.code || err.message); } }
      if (r) { try { await FB.auth.sendPasswordResetEmail(r.dataset.rst); m.textContent = r.dataset.rst + ' adresine şifre yenileme bağlantısı gönderildi.'; } catch (err) { m.textContent = 'Gönderilemedi: ' + (err.code || err.message); } }
    });
    $('kuAdd').addEventListener('click', async () => {
      const ad = $('kuAd').value.trim(), em = $('kuMail').value.trim().toLowerCase(), pw = $('kuPw').value, m = $('kuMsg');
      if (!ad || !em || pw.length < 6) { m.textContent = 'Ad, e-posta ve en az 6 karakterli şifre girin.'; return; }
      $('kuAdd').disabled = true; m.textContent = 'Hesap açılıyor…';
      const app2 = firebase.initializeApp(FB.cfg, 'yeni' + Date.now());
      if (window.__EMU) app2.auth().useEmulator('http://127.0.0.1:9099');
      try {
        const c = await app2.auth().createUserWithEmailAndPassword(em, pw);
        await fs.doc('users/' + c.user.uid).set({ ad, email: em, rol: 'pazarlamaci', aktif: true, olusturma: Date.now() });
        await fs.doc('teklif/' + c.user.uid).set({ son: Date.now() });
        m.textContent = `✓ ${ad} için hesap açıldı. Giriş: ${em} / belirlediğiniz şifre.`;
        $('kuAd').value = $('kuMail').value = $('kuPw').value = '';
      } catch (err) {
        m.textContent = err.code === 'auth/email-already-in-use' ? 'Bu e-posta ile zaten bir hesap var.' : err.code === 'auth/invalid-email' ? 'E-posta adresi geçersiz.' : 'Açılamadı: ' + (err.code || err.message);
      } finally { await app2.auth().signOut().catch(() => {}); await app2.delete().catch(() => {}); $('kuAdd').disabled = false; }
    });

    /* müşteri hesapları */
    let CU = [];
    fs.collection('customers').onSnapshot(s => { CU = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => String(a.ad).localeCompare(String(b.ad), 'tr')); const sel = $('mkCust'); if (!sel) return; const v = sel.value; sel.innerHTML = '<option value="">Müşteri seçin</option>' + CU.map(c => `<option value="${esc(c.id)}" ${c.id === v ? 'selected' : ''}>${esc(c.ad)}</option>`).join(''); draw(); }, () => {});
    $('mkAdd').addEventListener('click', async () => {
      const cid = $('mkCust').value, c = CU.find(x => x.id === cid), em = $('mkMail').value.trim().toLowerCase(), pw = $('mkPw').value, m = $('mkMsg');
      if (!c || !em || pw.length < 6) { m.textContent = 'Müşteri seçin, e-posta ve en az 6 karakterli şifre girin.'; return; }
      try { await fs.collection('siparis').limit(1).get(); } catch (err) { m.textContent = 'Önce yeni güvenlik kurallarını Firebase > Firestore > Kurallar bölümünde yayınlayın. Kurallar yayınlanmadan müşteri hesabı açılmaz (müşteri her şeyi görebilirdi).'; return; }
      $('mkAdd').disabled = true; m.textContent = 'Hesap açılıyor…';
      const app2 = firebase.initializeApp(FB.cfg, 'musteri' + Date.now());
      if (window.__EMU) app2.auth().useEmulator('http://127.0.0.1:9099');
      try {
        const r = await app2.auth().createUserWithEmailAndPassword(em, pw);
        await fs.doc('users/' + r.user.uid).set({ ad: c.ad, email: em, rol: 'musteri', musteriId: c.id, aktif: true, olusturma: Date.now() });
        m.textContent = `✓ ${c.ad} için müşteri hesabı açıldı. Giriş adresi: ${location.origin + location.pathname.replace(/[^/]*$/, '')}siparis.html · ${em} / belirlediğiniz şifre.`;
        $('mkMail').value = $('mkPw').value = '';
      } catch (err) {
        m.textContent = err.code === 'auth/email-already-in-use' ? 'Bu e-posta ile zaten bir hesap var.' : err.code === 'auth/invalid-email' ? 'E-posta adresi geçersiz.' : 'Açılamadı: ' + (err.code || err.message);
      } finally { await app2.auth().signOut().catch(() => {}); await app2.delete().catch(() => {}); $('mkAdd').disabled = false; }
    });

    /* müşterilere açık katalog: yalnız gerekli alanlar (tedarikçi notları, eski fiyat vb. gitmez) */
    const MK = 16, mkOf = id => { let x = 0; for (const ch of String(id)) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x % MK; };
    const stable = o => o && typeof o === 'object' ? '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}' : JSON.stringify(o);
    let mkCur = null, prodNow = null, mkT = null;
    fs.collection('mkatalog').onSnapshot(s => { if (s.metadata.fromCache && !mkCur) return; mkCur = {}; s.docs.forEach(d => mkCur[d.id] = d.data().p || {}); mkSync(); }, () => {});
    FB.db.collection('products').onSnapshot(s => { if (s.metadata && s.metadata.fromCache) return; prodNow = s.docs; mkSync(); }, () => {});
    function mkSync() { clearTimeout(mkT); mkT = setTimeout(async () => {
      if (!mkCur || !prodNow) return;
      const ch = {}; for (let i = 0; i < MK; i++) ch['p' + String(i).padStart(2, '0')] = {};
      for (const d of prodNow) { const x = d.data() || {}; ch['p' + String(mkOf(d.id)).padStart(2, '0')][d.id] = { kod: String(x.kod ?? '').trim() || d.id, ad: String(x.ad ?? ''), kategori: x.kategori || 'Diğer', grup: String(x.grup ?? ''), birim: x.birim || 'adet', paket: +x.paket || 0, fiyat: +x.fiyat || 0, para: x.para || 'TL', kdv: x.kdv === 0 ? 0 : (+x.kdv || 20) }; }
      try { for (const k in ch) if (stable(ch[k]) !== stable(mkCur[k] || {})) await fs.doc('mkatalog/' + k).set({ p: ch[k] }); } catch (e) { console.warn('mkatalog', e); }
    }, 2500); }

    /* yapay zeka anahtarı */
    fs.doc('gizli/ai').get().then(s => { if (s.exists && s.data().key) { $('aiKey').placeholder = 'Kayıtlı anahtar var (…' + String(s.data().key).slice(-4) + ')'; } }).catch(() => {});
    $('aiSave').addEventListener('click', async () => { const k = $('aiKey').value.trim(); if (!k) { $('aiMsg').textContent = 'Anahtarı yapıştırın.'; return; } try { await fs.doc('gizli/ai').set({ key: k }); FB.setAiKey(k); $('aiKey').value = ''; $('aiMsg').textContent = '✓ Kaydedildi. Okuma düğmeleri sayfa yenilenince görünür.'; } catch (err) { $('aiMsg').textContent = 'Kaydedilemedi: ' + (err.code || err.message); } });
    $('aiDel').addEventListener('click', async () => { try { await fs.doc('gizli/ai').delete(); FB.setAiKey(null); $('aiKey').placeholder = 'sk-ant-…'; $('aiMsg').textContent = '✓ Anahtar kaldırıldı. Yapay zeka okuma kapandı.'; } catch (err) { $('aiMsg').textContent = 'Kaldırılamadı: ' + (err.code || err.message); } });

    /* aktarma */
    async function writeMany(list) { // list: [path, data]
      for (let i = 0; i < list.length; i += 400) { const b = fs.batch(); for (const [p, d] of list.slice(i, i + 400)) b.set(fs.doc(p), d); await b.commit(); }
    }
    $('yeBtn').addEventListener('click', async () => {
      const f = $('yeFile').files[0], m = t => $('yeMsg').textContent = t;
      if (!f) { m('Önce yedek dosyasını seçin.'); return; }
      $('yeBtn').disabled = true;
      try {
        const Y = JSON.parse(await f.text());
        if (!Y || !Array.isArray(Y.products)) throw new Error('Bu dosya bir yedek değil.');
        if (!Y.products.length) throw new Error('Bu dosyada ürün yok. Claude\'daki programdan indirilen "sulama-teklif-yedek" dosyasını seçin (yaklaşık 3 MB).');
        m(`Ürünler aktarılıyor (${Y.products.length})…`);
        for (const p of Y.products) { const { _id, ...d } = p; await FB.db.doc('products/' + _id).set(d); }
        await FB.db.flush();
        const W = [];
        for (const c of Y.customers || []) { const { id, _id, ...d } = c; W.push(['customers/' + (id || _id), d]); }
        for (const k in Y.settings || {}) W.push(['settings/' + k, Y.settings[k]]);
        for (const a of Y.arsiv || []) { W.push(['arsiv/' + a._id, a.meta]); for (const p of a.parca || []) W.push([`arsiv/${a._id}/parca/${p.n}`, { items: p.items }]); }
        const me = FB.me(); let nq = 0;
        for (const q of Y.teklif || []) { const { _id, _uid, ...d } = q; W.push([`teklif/${me}/items/${_id}`, d]); nq++; }
        if (nq) W.push(['teklif/' + me, { son: Date.now() }]);
        m(`Müşteriler, ayarlar, arşiv ve teklifler aktarılıyor (${W.length} kayıt)…`);
        await writeMany(W);
        m(`✓ Aktarıldı: ${Y.products.length} ürün, ${(Y.customers || []).length} müşteri, ${(Y.arsiv || []).length} arşiv listesi, ${nq} teklif.`);
      } catch (err) { m('Aktarılamadı: ' + (err.code || err.message)); }
      finally { $('yeBtn').disabled = false; }
    });
    $('yeOut').addEventListener('click', async () => {
      const m = t => $('yeMsg').textContent = t; m('Yedek hazırlanıyor…');
      try {
        const Y = { v: 1, kaynak: 'pwa', tarih: new Date().toISOString(), products: [], customers: [], settings: {}, arsiv: [], teklif: [] };
        (await FB.db.collection('products').get()).docs.forEach(d => Y.products.push({ ...d.data(), _id: d.id }));
        (await fs.collection('customers').get()).docs.forEach(d => Y.customers.push({ ...d.data(), id: d.id }));
        (await fs.collection('settings').get()).docs.forEach(d => Y.settings[d.id] = d.data());
        for (const a of (await fs.collection('arsiv').get()).docs) { const parca = (await fs.collection(`arsiv/${a.id}/parca`).get()).docs.map(p => ({ n: p.id, items: p.data().items || [] })); Y.arsiv.push({ _id: a.id, meta: a.data(), parca }); }
        for (const t of (await fs.collection('teklif').get()).docs) (await fs.collection(`teklif/${t.id}/items`).get()).docs.forEach(q => Y.teklif.push({ ...q.data(), _id: q.id, _uid: t.id }));
        const dl = await claude.use('downloads');
        await dl.save({ filename: `yeni-program-yedegi-${new Date().toISOString().slice(0, 10)}.json`, data: new TextEncoder().encode(JSON.stringify(Y)) });
        m(`✓ Yedek indirildi: ${Y.products.length} ürün, ${Y.customers.length} müşteri, ${Y.teklif.length} teklif.`);
      } catch (err) { m('Yedek alınamadı: ' + (err.code || err.message)); }
    });
  });
})();
