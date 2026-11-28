/* ============================================================
   Popup Admin — Firestore `popups` কালেকশনের CRUD
   অ্যাডমিনই একমাত্র এডিট করতে পারে (firestore.rules দ্বারা নিয়ন্ত্রিত)
   ============================================================ */
(function () {
  let editingPopupId = null;
  let draftImages = [];
  let draftForm = null;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const $ = (id) => document.getElementById(id);
  const toast = (msg) => (typeof showToast === 'function' ? showToast(msg) : alert(msg));

  /* ---------- Helpers ---------- */
  function toLocalInput(ts) {
    if (!ts) return '';
    const d = ts.toDate ? ts.toDate() : (ts instanceof Date ? ts : null);
    if (!d) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function fromLocalInput(val) {
    if (!val) return null;
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : firebase.firestore.Timestamp.fromDate(d);
  }

  /* ---------- Popup list ---------- */
  window.openPopupAdmin = () => {
    if (typeof openDrawer === 'function') openDrawer('popupAdminDrawer');
    renderPopupList();
  };

  function renderPopupList() {
    const list = $('popupAdminList');
    if (!list) return;
    list.innerHTML = '<p style="color:var(--ink-soft);">লোড হচ্ছে...</p>';
    db.collection('popups').orderBy('createdAt', 'desc').onSnapshot(
      snap => {
        if (snap.empty) {
          list.innerHTML = '<p style="color:var(--ink-soft); text-align:center; padding:16px;">এখনো কোনো পপ-আপ নেই। উপরে থেকে তৈরি করুন।</p>';
          return;
        }
        list.innerHTML = snap.docs.map(d => {
          const p = d.data();
          const typeLabel = { text: '📝 টেক্সট', image: '🖼️ ইমেজ পোস্টার', carousel: '🎠 ক্যারোসেল' }[p.type] || p.type;
          const enabled = p.enabled === true;
          const scheduleText = (() => {
            const s = p.scheduleStart?.toDate?.();
            const e = p.scheduleEnd?.toDate?.();
            if (!s && !e) return 'সবসময়';
            return `${s ? s.toLocaleDateString('bn-BD') : '...'} → ${e ? e.toLocaleDateString('bn-BD') : '...'}`;
          })();
          return `
            <div class="order-card" style="text-align:left;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div>
                  <b>${esc(p.name || '(নামহীন)')}</b>
                  <div style="font-size:.78rem; color:var(--ink-soft); margin-top:2px;">${typeLabel} · ${esc(scheduleText)}</div>
                  <div style="font-size:.72rem; color:var(--ink-soft); margin-top:2px;">ভিউ/দিন: ${p.maxViewsPerDay || 0} · প্রায়োরিটি: ${p.priority || 0}</div>
                </div>
                <label style="display:flex; align-items:center; gap:6px; font-size:.75rem; cursor:pointer;">
                  <input type="checkbox" ${enabled ? 'checked' : ''} onchange="togglePopupEnabled('${d.id}', this.checked)">
                  চালু
                </label>
              </div>
              <div style="display:flex; gap:8px; margin-top:10px;">
                <button class="btn-admin" style="flex:1;" onclick="openPopupForm('${d.id}')">এডিট</button>
                <button class="btn-admin danger" style="flex:1; background:var(--danger-soft); color:var(--danger);" onclick="deletePopup('${d.id}')">ডিলিট</button>
              </div>
            </div>`;
        }).join('');
      },
      err => { list.innerHTML = '<p style="color:var(--danger);">লোড ব্যর্থ: ' + esc(err.message) + '</p>'; }
    );
  }

  window.togglePopupEnabled = async (id, enabled) => {
    try {
      await db.collection('popups').doc(id).update({ enabled });
      toast(enabled ? 'চালু হয়েছে' : 'বন্ধ হয়েছে');
    } catch (e) { alert('সমস্যা: ' + e.message); }
  };

  window.deletePopup = async (id) => {
    if (!confirm('এই পপ-আপটি ডিলিট করতে চান?')) return;
    try {
      await db.collection('popups').doc(id).delete();
      toast('ডিলিট হয়েছে');
    } catch (e) { alert('ডিলিট ব্যর্থ: ' + e.message); }
  };

  /* ---------- Form open ---------- */
  window.openPopupForm = async (id) => {
    editingPopupId = id || null;
    draftImages = [];
    const isEdit = !!id;

    // ডিফল্ট মান
    draftForm = {
      name: '',
      enabled: true,
      priority: 0,
      type: 'text',
      title: '',
      subtitle: '',
      oldPriceText: '',
      newPriceText: '',
      savedText: '',
      badgeText: '',
      featuresTitle: '',
      features: [],
      footnoteText: '',
      backgroundColor: '#fff8f0',
      backgroundImage: '',
      textColor: '#2b1a0e',
      ctaText: '',
      ctaLink: '',
      ctaColor: '',
      images: [],
      carouselInterval: 0,
      showDelaySeconds: 2,
      autoCloseSeconds: 0,
      maxViewsPerDay: 1,
      scheduleStart: null,
      scheduleEnd: null
    };

    if (isEdit) {
      const doc = await db.collection('popups').doc(id).get();
      if (doc.exists) {
        draftForm = { ...draftForm, ...doc.data() };
        draftImages = Array.isArray(draftForm.images) ? [...draftForm.images] : [];
        draftForm.features = Array.isArray(draftForm.features) ? [...draftForm.features] : [];
      }
    }

    $('popupFormTitle').textContent = isEdit ? 'পপ-আপ এডিট' : 'নতুন পপ-আপ';
    fillPopupForm();
    if (typeof openDrawer === 'function') openDrawer('popupFormDrawer');
  };

  /* ---------- Fill form ---------- */
  function fillPopupForm() {
    const f = draftForm;
    const set = (id, v) => { const el = $(id); if (el) el.value = v; };
    const setChk = (id, v) => { const el = $(id); if (el) el.checked = v; };

    setChk('pfEnabled', f.enabled !== false);
    set('pfName', f.name || '');
    set('pfPriority', f.priority || 0);
    set('pfType', f.type || 'text');
    set('pfTitle', f.title || '');
    set('pfSubtitle', f.subtitle || '');
    set('pfOldPrice', f.oldPriceText || '');
    set('pfNewPrice', f.newPriceText || '');
    set('pfSaved', f.savedText || '');
    set('pfBadge', f.badgeText || '');
    set('pfFeatTitle', f.featuresTitle || '');
    set('pfFeatures', Array.isArray(f.features) ? f.features.join('\n') : '');
    set('pfFootnote', f.footnoteText || '');
    set('pfBgColor', f.backgroundColor || '#fff8f0');
    set('pfBgImage', f.backgroundImage || '');
    set('pfTextColor', f.textColor || '#2b1a0e');
    set('pfCtaText', f.ctaText || '');
    set('pfCtaLink', f.ctaLink || '');
    set('pfCtaColor', f.ctaColor || '');
    set('pfCarouselInterval', f.carouselInterval || 0);
    set('pfShowDelay', f.showDelaySeconds ?? 2);
    set('pfAutoClose', f.autoCloseSeconds || 0);
    set('pfMaxViews', f.maxViewsPerDay ?? 1);
    set('pfStart', toLocalInput(f.scheduleStart));
    set('pfEnd', toLocalInput(f.scheduleEnd));

    applyTypeVisibility();
    renderPopupImagesPreview();
  }

  function applyTypeVisibility() {
    const type = $('pfType')?.value || 'text';
    ['pfTextGroup', 'pfImageGroup', 'pfCarouselGroup'].forEach(id => {
      const el = $(id); if (el) el.style.display = 'none';
    });
    if (type === 'text') $('pfTextGroup').style.display = 'block';
    if (type === 'image') $('pfImageGroup').style.display = 'block';
    if (type === 'carousel') { $('pfImageGroup').style.display = 'block'; $('pfCarouselGroup').style.display = 'block'; }
  }
  window.__applyTypeVisibility = applyTypeVisibility;

  /* ---------- Images ---------- */
  function renderPopupImagesPreview() {
    const c = $('pfImgPreview');
    if (!c) return;
    if (!draftImages.length) { c.innerHTML = '<small style="color:var(--ink-soft);">কোনো ছবি নেই</small>'; return; }
    c.innerHTML = draftImages.map((u, i) => `
      <div style="position:relative; flex-shrink:0;">
        <img src="${esc(u)}" alt="" style="height:64px; width:64px; object-fit:cover; border-radius:8px;">
        <button type="button" onclick="__removePopupImage(${i})"
                style="position:absolute; top:-6px; right:-6px; width:20px; height:20px; border-radius:50%; background:#dc2626; color:#fff; border:none; font-size:12px; line-height:1; cursor:pointer;">×</button>
      </div>`).join('');
  }
  window.__removePopupImage = (i) => {
    draftImages.splice(i, 1);
    renderPopupImagesPreview();
  };

  window.__handlePopupImageUpload = async (input) => {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    if (typeof uploadToStorage !== 'function') { alert('uploadToStorage not available'); return; }
    try {
      for (const file of files) {
        toast('আপলোড হচ্ছে...');
        const url = await uploadToStorage(file, 'popups');
        draftImages.push(url);
      }
      renderPopupImagesPreview();
      toast('ছবি যোগ হয়েছে');
    } catch (e) { alert('আপলোড ব্যর্থ: ' + e.message); }
    input.value = '';
  };

  /* ---------- Save ---------- */
  window.savePopup = async () => {
    const get = (id) => $(id)?.value ?? '';
    const getNum = (id) => Number($(id)?.value) || 0;

    const payload = {
      name: get('pfName').trim() || 'Untitled Popup',
      enabled: !!$('pfEnabled').checked,
      priority: getNum('pfPriority'),
      type: get('pfType'),
      title: get('pfTitle').trim(),
      subtitle: get('pfSubtitle').trim(),
      oldPriceText: get('pfOldPrice').trim(),
      newPriceText: get('pfNewPrice').trim(),
      savedText: get('pfSaved').trim(),
      badgeText: get('pfBadge').trim(),
      featuresTitle: get('pfFeatTitle').trim(),
      features: get('pfFeatures').split('\n').map(s => s.trim()).filter(Boolean),
      footnoteText: get('pfFootnote').trim(),
      backgroundColor: get('pfBgColor') || '#fff8f0',
      backgroundImage: get('pfBgImage').trim(),
      textColor: get('pfTextColor') || '#2b1a0e',
      ctaText: get('pfCtaText').trim(),
      ctaLink: get('pfCtaLink').trim(),
      ctaColor: get('pfCtaColor').trim(),
      images: draftImages.slice(),
      carouselInterval: getNum('pfCarouselInterval'),
      showDelaySeconds: Math.max(0, getNum('pfShowDelay')),
      autoCloseSeconds: Math.max(0, getNum('pfAutoClose')),
      maxViewsPerDay: Math.max(0, getNum('pfMaxViews')),
      scheduleStart: fromLocalInput(get('pfStart')),
      scheduleEnd: fromLocalInput(get('pfEnd')),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (!payload.title && payload.type === 'text' && !payload.images.length) {
      if (!confirm('টেক্সট বা ছবি কিছু নেই — তবুও সেভ করবেন?')) return;
    }

    const btn = $('pfSaveBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'সেভ হচ্ছে...'; }
    try {
      if (editingPopupId) {
        await db.collection('popups').doc(editingPopupId).set(payload, { merge: true });
      } else {
        payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        await db.collection('popups').add(payload);
      }
      toast('সেভ হয়েছে ✓');
      if (typeof closeAllDrawers === 'function') closeAllDrawers();
    } catch (e) {
      alert('সেভ ব্যর্থ: ' + e.message);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'সেভ করুন'; }
    }
  };
})();
