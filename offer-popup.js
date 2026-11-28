/* ============================================================
   Offer Popup — Customer-facing engine
   সমস্ত কনটেন্ট Firestore `popups` কালেকশন থেকে আসে।
   কোনো হার্ডকোডেড কনটেন্ট নেই।
   ============================================================ */
(function () {
  const SESSION_KEY = 'shuvon_popup_session_ids';
  const DAILY_KEY_PREFIX = 'shuvon_popup_daily_';
  const MAX_POPUPS_PER_PAGE = 1; // এক পেজ লোডে সর্বোচ্চ ১টি

  let shownThisLoad = false;
  let currentPopup = null;
  let overlayEl = null;
  let carouselTimer = null;
  let autoCloseTimer = null;

  /* ---------- Utils ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const safeUrl = (u) => {
    try { const x = new URL(String(u || '').trim()); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : ''; }
    catch { return ''; }
  };
  const today = () => new Date().toISOString().slice(0, 10);

  function dailyCount(id) {
    try {
      const raw = localStorage.getItem(DAILY_KEY_PREFIX + id);
      if (!raw) return 0;
      const d = JSON.parse(raw);
      return d.date === today() ? Number(d.count || 0) : 0;
    } catch { return 0; }
  }
  function bumpDailyCount(id) {
    try {
      const c = dailyCount(id);
      localStorage.setItem(DAILY_KEY_PREFIX + id, JSON.stringify({ date: today(), count: c + 1 }));
    } catch {}
  }

  function getSessionShownIds() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]'); }
    catch { return []; }
  }
  function markSessionShown(id) {
    try {
      const list = getSessionShownIds();
      if (!list.includes(id)) { list.push(id); sessionStorage.setItem(SESSION_KEY, JSON.stringify(list)); }
    } catch {}
  }

  function withinSchedule(p, now) {
    const start = p.scheduleStart?.toMillis?.() || 0;
    const end = p.scheduleEnd?.toMillis?.() || 0;
    if (start && now < start) return false;
    if (end && now > end) return false;
    return true;
  }

  /* ---------- Eligible popups ---------- */
  function pickPopup(popups) {
    const shownIds = getSessionShownIds();
    const now = Date.now();
    return popups
      .filter(p => p.enabled === true)
      .filter(p => withinSchedule(p, now))
      .filter(p => {
        const max = Number(p.maxViewsPerDay || 0);
        return max <= 0 || dailyCount(p.id) < max;
      })
      .filter(p => !shownIds.includes(p.id))
      .sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0))[0] || null;
  }

  /* ---------- HTML builders ---------- */
  function buildTextPopup(p) {
    const bgColor = esc(p.backgroundColor || '#fff8f0');
    const bgImage = safeUrl(p.backgroundImage);
    const textColor = esc(p.textColor || '#2b1a0e');
    const style = `background:${bgImage ? `url('${bgImage}') center/cover` : bgColor};color:${textColor};`;
    const features = Array.isArray(p.features) ? p.features.filter(Boolean) : [];
    return `
      <div class="offer-popup offer-popup--text" style="${style}">
        <button class="offer-popup-close" aria-label="বন্ধ">×</button>
        ${p.badgeText ? `<div class="offer-popup-ribbon">${esc(p.badgeText)}</div>` : ''}
        <div class="offer-popup-header">
          ${p.title ? `<h2>${esc(p.title)}</h2>` : ''}
          ${p.subtitle ? `<p class="offer-popup-subtitle">${esc(p.subtitle)}</p>` : ''}
          ${(p.oldPriceText || p.newPriceText) ? `
            <div class="offer-popup-price">
              ${p.oldPriceText ? `<span class="price-old">${esc(p.oldPriceText)}</span>` : ''}
              ${p.newPriceText ? `<span class="price-new">${esc(p.newPriceText)}</span>` : ''}
            </div>` : ''}
          ${p.savedText ? `<div class="offer-popup-save">${esc(p.savedText)}</div>` : ''}
        </div>
        ${features.length ? `
          <div class="offer-popup-body">
            ${p.featuresTitle ? `<h3>${esc(p.featuresTitle)}</h3>` : ''}
            <ul class="offer-features">${features.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
          </div>` : ''}
        ${p.ctaText && safeUrl(p.ctaLink) ? `
          <a class="offer-popup-cta" href="${esc(safeUrl(p.ctaLink))}" target="_blank" rel="noopener"
             style="background:${esc(p.ctaColor || 'linear-gradient(135deg,#25d366,#128c7e)')}">
            ${esc(p.ctaText)}
          </a>` : ''}
        ${p.footnoteText ? `<p class="offer-popup-footnote">${esc(p.footnoteText)}</p>` : ''}
      </div>`;
  }

  function buildImagePopup(p) {
    const imgs = Array.isArray(p.images) ? p.images.filter(safeUrl) : [];
    const imgUrl = imgs[0] || '';
    return `
      <div class="offer-popup offer-popup--image" style="background:${esc(p.backgroundColor || '#fff')}">
        <button class="offer-popup-close" aria-label="বন্ধ">×</button>
        ${imgUrl ? `<img class="popup-poster-img" src="${esc(imgUrl)}" alt="">` : ''}
        ${p.ctaText && safeUrl(p.ctaLink) ? `
          <a class="offer-popup-cta" href="${esc(safeUrl(p.ctaLink))}" target="_blank" rel="noopener"
             style="background:${esc(p.ctaColor || 'linear-gradient(135deg,#25d366,#128c7e)')}">
            ${esc(p.ctaText)}
          </a>` : ''}
      </div>`;
  }

  function buildCarouselPopup(p) {
    const imgs = Array.isArray(p.images) ? p.images.filter(safeUrl) : [];
    if (!imgs.length) return buildTextPopup(p);
    return `
      <div class="offer-popup offer-popup--carousel" style="background:${esc(p.backgroundColor || '#fff')}">
        <button class="offer-popup-close" aria-label="বন্ধ">×</button>
        <div class="popup-carousel">
          <div class="popup-carousel-track">
            ${imgs.map((u, i) => `<div class="popup-slide ${i === 0 ? 'active' : ''}" style="background-image:url('${esc(u)}')"></div>`).join('')}
          </div>
          ${imgs.length > 1 ? `
            <button class="popup-carousel-nav prev" aria-label="আগের" disabled>‹</button>
            <button class="popup-carousel-nav next" aria-label="পরের">›</button>
            <div class="popup-carousel-dots">
              ${imgs.map((_, i) => `<span class="${i === 0 ? 'active' : ''}" data-idx="${i}"></span>`).join('')}
            </div>` : ''}
        </div>
        ${p.ctaText && safeUrl(p.ctaLink) ? `
          <a class="offer-popup-cta" href="${esc(safeUrl(p.ctaLink))}" target="_blank" rel="noopener"
             style="background:${esc(p.ctaColor || 'linear-gradient(135deg,#25d366,#128c7e)')}">
            ${esc(p.ctaText)}
          </a>` : ''}
      </div>`;
  }

  function buildPopup(p) {
    if (p.type === 'image') return buildImagePopup(p);
    if (p.type === 'carousel') return buildCarouselPopup(p);
    return buildTextPopup(p);
  }

  /* ---------- Show ---------- */
  function show(p) {
    if (shownThisLoad || currentPopup) return;
    shownThisLoad = true;
    currentPopup = p;

    overlayEl = document.createElement('div');
    overlayEl.className = 'offer-popup-overlay';
    overlayEl.setAttribute('aria-hidden', 'false');
    overlayEl.innerHTML = buildPopup(p);
    document.body.appendChild(overlayEl);

    requestAnimationFrame(() => overlayEl.classList.add('open'));
    document.body.style.overflow = 'hidden';

    bumpDailyCount(p.id);
    markSessionShown(p.id);

    // Close handlers
    const closeBtn = overlayEl.querySelector('.offer-popup-close');
    closeBtn?.addEventListener('click', close);
    overlayEl.addEventListener('click', (e) => { if (e.target === overlayEl) close(); });
    document.addEventListener('keydown', escHandler);

    // Carousel setup
    if (p.type === 'carousel') setupCarousel(p);

    // Auto-close timer
    const acSec = Number(p.autoCloseSeconds || 0);
    if (acSec > 0) autoCloseTimer = setTimeout(close, acSec * 1000);
  }

  function setupCarousel(p) {
    const track = overlayEl.querySelector('.popup-carousel-track');
    if (!track) return;
    const slides = [...track.querySelectorAll('.popup-slide')];
    const dots = [...overlayEl.querySelectorAll('.popup-carousel-dots span')];
    const prev = overlayEl.querySelector('.popup-carousel-nav.prev');
    const next = overlayEl.querySelector('.popup-carousel-nav.next');
    if (slides.length < 2) return;

    let idx = 0;
    const go = (i) => {
      slides[idx].classList.remove('active');
      dots[idx]?.classList.remove('active');
      idx = (i + slides.length) % slides.length;
      slides[idx].classList.add('active');
      dots[idx]?.classList.add('active');
      if (prev) prev.disabled = idx === 0;
      if (next) next.disabled = idx === slides.length - 1;
    };
    prev?.addEventListener('click', () => { resetAuto(); go(idx - 1); });
    next?.addEventListener('click', () => { resetAuto(); go(idx + 1); });
    dots.forEach(d => d.addEventListener('click', () => {
      resetAuto();
      go(Number(d.dataset.idx));
    }));

    const intervalSec = Number(p.carouselInterval || 0);
    if (intervalSec > 0) {
      const tick = () => { go(idx + 1); };
      carouselTimer = setInterval(tick, intervalSec * 1000);
      const resetAuto = () => {
        if (carouselTimer) clearInterval(carouselTimer);
        carouselTimer = setInterval(tick, intervalSec * 1000);
      };
    }
  }

  /* ---------- Close ---------- */
  function close() {
    if (!overlayEl) return;
    overlayEl.classList.remove('open');
    if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; }
    if (autoCloseTimer) { clearTimeout(autoCloseTimer); autoCloseTimer = null; }
    document.removeEventListener('keydown', escHandler);
    setTimeout(() => {
      overlayEl?.remove();
      overlayEl = null;
      currentPopup = null;
      document.body.style.overflow = '';
    }, 350);
  }
  function escHandler(e) { if (e.key === 'Escape') close(); }

  /* ---------- Init ---------- */
  function init() {
    if (typeof db === 'undefined' || !db.collection) {
      setTimeout(init, 400);
      return;
    }
    db.collection('popups').onSnapshot(
      snap => {
        const popups = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const chosen = pickPopup(popups);
        if (!chosen) return;
        if (shownThisLoad || currentPopup) return;
        const delay = Math.max(0, Number(chosen.showDelaySeconds || 0)) * 1000;
        setTimeout(() => show(chosen), delay);
      },
      err => console.warn('[Popup] load failed:', err)
    );
  }

  // `/admin` URL-এ ও ?nopopup=1-এ পপ-আপ স্কিপ
  const params = new URLSearchParams(location.search);
  if (params.get('nopopup') === '1') return;
  if (/\/admin\/?$/i.test(location.pathname)) return;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
