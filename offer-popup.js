/* ============================================================
   Offer Popup 
   নিজের HTML ও DOM নিজেই তৈরি করে। index.html-এ শুধু script ট্যাগ লাগবে।
   ============================================================ */
(function initOfferPopup() {
  /* ---------- ⚙️ কনফিগ (এখানেই সব এডিট করুন) ---------- */
  const CONFIG = {
    showDelayMs: 2500,                    // ২.৫ সেকেন্ড পর দেখাবে
    cooldownMs: 24 * 60 * 60 * 1000,      // ২৪ ঘণ্টায় একবার
    storageKey: 'shuvon_offer_popup_last_shown',
    offerTitle: '৳৬০০০ টাকার প্রিমিয়াম ওয়েবসাইট',
    oldPrice: '৳৬,০০০',
    newPrice: '৳২,৪৯৯',
    savedText: '💰 সেভ করুন ৳৩,৫০১ (৫৮% ছাড়)',
    features: [
      '🌐 ফ্রি সাব-ডোমেইন',
      '🔐 Firebase Auth + Firestore',
      '🖼️ ফ্রি ইমেজ হোস্টিং (Cloudinary)',
      '👨‍💼 ফুল অ্যাডমিন প্যানেল',
      '📦 অর্ডার ম্যানেজমেন্ট',
      '💳 bKash পেমেন্ট সিস্টেম',
      '💬 লাইভ কাস্টমার চ্যাট',
      '📱 PWA সাপোর্ট',
      '🔍 SEO অপটিমাইজড',
      '📱 মোবাইল রেসপনসিভ',
      '🛡️ ১ বছরের ফ্রি সাপোর্ট',
      '⚡ সুপারফাস্ট লোডিং'
    ],
    ctaText: '🚀 এখনই অর্ডার করুন',
    ctaMessage: 'আমি ২৪৯৯ টাকার ওয়েবসাইট অফারটি নিতে চাই',
    footnote: '⏳ অফার সীমিত সময়ের জন্য — আজই যোগাযোগ করুন'
  };

  /* ---------- WhatsApp নম্বর (STORE_CONFIG থেকে অটো নেয়) ---------- */
  const waNum = (typeof STORE_CONFIG !== 'undefined' && STORE_CONFIG.whatsappNumber)
    ? String(STORE_CONFIG.whatsappNumber).replace(/[^0-9]/g, '')
    : '8801786689656';

  /* ---------- বাইপাস চেক ---------- */
  const params = new URLSearchParams(location.search);
  if (params.get('nopopup') === '1') return;
  if (/\/admin\/?$/i.test(location.pathname)) return;

  /* ---------- কুলডাউন চেক ---------- */
  function shouldShow() {
    try {
      const last = Number(localStorage.getItem(CONFIG.storageKey) || 0);
      return !last || (Date.now() - last) > CONFIG.cooldownMs;
    } catch (_) { return true; }
  }
  if (!shouldShow()) return;

  /* ---------- HTML তৈরি ---------- */
  const featuresHTML = CONFIG.features
    .map(f => `<li>${f}</li>`)
    .join('');

  const waLink =
    'https://wa.me/' + waNum +
    '?text=' + encodeURIComponent(CONFIG.ctaMessage);

  const html = `
    <div class="offer-popup-overlay" id="offerPopupOverlay" aria-hidden="true">
      <div class="offer-popup" role="dialog" aria-modal="true" aria-labelledby="offerPopupTitle">
        <button class="offer-popup-close" id="offerPopupClose" aria-label="বন্ধ করুন">×</button>
        <div class="offer-popup-ribbon">🔥 সীমিত সময়ের অফার</div>

        <div class="offer-popup-header">
          <h2 id="offerPopupTitle">${CONFIG.offerTitle}</h2>
          <p class="offer-popup-subtitle">এখন পাচ্ছেন মাত্র</p>
          <div class="offer-popup-price">
            <span class="price-old">${CONFIG.oldPrice}</span>
            <span class="price-new">${CONFIG.newPrice}</span>
          </div>
          <div class="offer-popup-save">${CONFIG.savedText}</div>
        </div>

        <div class="offer-popup-body">
          <h3>সাথে ফ্রি যা যা থাকছে:</h3>
          <ul class="offer-features">${featuresHTML}</ul>
        </div>

        <a class="offer-popup-cta" href="${waLink}" target="_blank" rel="noopener">
          ${CONFIG.ctaText}
        </a>
        <p class="offer-popup-footnote">${CONFIG.footnote}</p>
      </div>
    </div>`;

  /* ---------- DOM-এ insert ---------- */
  const wrap = document.createElement('div');
  wrap.innerHTML = html.trim();
  const overlay = wrap.firstElementChild;
  document.body.appendChild(overlay);

  const closeBtn = overlay.querySelector('#offerPopupClose');

  function openPopup() {
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closePopup() {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    try { localStorage.setItem(CONFIG.storageKey, String(Date.now())); } catch (_) {}
  }

  /* ---------- ইভেন্ট ---------- */
  closeBtn.addEventListener('click', closePopup);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closePopup(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay.classList.contains('open')) closePopup();
  });

  /* ---------- ডিলে-শো ---------- */
  setTimeout(openPopup, CONFIG.showDelayMs);
})();
