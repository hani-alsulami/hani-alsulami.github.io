/* Arabic reading mode for the articles section.
   The header button switches every article (and the articles list) to Arabic and back.
   Translations are static files in articles/ar/<slug>.json, written once when an article is
   published, so nothing is translated in the reader's browser. Figures, code, links and the
   sources list stay exactly as published. The choice is remembered for the next page. */
(function () {
  var KEY = 'articles-lang';
  var btn = document.getElementById('langToggle');
  var main = document.querySelector('main.page');
  if (!btn || !main) return;

  var isIndex = !document.querySelector('article.prose');
  var original = new Map();          // element -> original innerHTML
  var cache = {};                    // slug -> translation (or null when missing)
  var fontLoaded = false;

  var UI = {
    indexTag: 'نشر — مقالات',
    indexTitle: 'المقالات',
    indexIntro: 'مقالات مطوّلة عن إدارة العمليات الأمنية وهندسة الاكتشاف وقيادة الدفاع السيبراني، مع مصدر لكل معلومة.',
    read: 'اقرأ المقالة ←',
    backProfile: '→ العودة إلى الملف الشخصي',
    backAll: '→ كل المقالات',
    sources: '// المصادر',
    article: 'مقالة',
    minRead: 'دقائق قراءة',
    missing: 'الترجمة العربية لهذه المقالة غير متوفرة بعد، فهي معروضة بالإنجليزية.',
    note: 'ترجمة عربية للنص الأصلي. الأشكال والمصادر والروابط كما نُشرت.'
  };

  function store(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }

  function keep(el) { if (el && !original.has(el)) original.set(el, el.innerHTML); }
  function set(el, html) { if (el) { keep(el); el.innerHTML = html; } }
  function text(el, s) { if (el) { keep(el); el.textContent = s; } }
  function esc(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }

  function loadFont() {
    if (fontLoaded) return;
    fontLoaded = true;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  }

  function slugFrom(href) {
    var m = /([^\/?#]+)\.html(?:[?#].*)?$/.exec(href || '');
    return m ? m[1] : '';
  }

  function fetchAr(slug) {
    if (slug in cache) return Promise.resolve(cache[slug]);
    return fetch('ar/' + encodeURIComponent(slug) + '.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (j) { cache[slug] = j && j.title ? j : null; return cache[slug]; });
  }

  function label(ar) {
    btn.setAttribute('aria-pressed', ar ? 'true' : 'false');
    btn.querySelector('.lt-text').textContent = ar ? 'English' : 'العربية';
    btn.setAttribute('lang', ar ? 'en' : 'ar');
    btn.setAttribute('aria-label', ar ? 'Show the articles in English' : 'اعرض المقالات بالعربية');
  }

  function restore() {
    original.forEach(function (html, el) { el.innerHTML = html; });
    original.clear();
    main.removeAttribute('dir');
    main.querySelectorAll('[dir]').forEach(function (el) { el.removeAttribute('dir'); });
    main.removeAttribute('lang');
    document.documentElement.classList.remove('lang-ar');
    var n = document.getElementById('arNote'); if (n) n.remove();
  }

  function rtl() {
    loadFont();
    main.setAttribute('dir', 'rtl');
    main.setAttribute('lang', 'ar');
    document.documentElement.classList.add('lang-ar');
  }

  function note(msg, warn) {
    var n = document.getElementById('arNote');
    if (!n) {
      n = document.createElement('p');
      n.id = 'arNote';
      var meta = main.querySelector('.article-meta') || main.querySelector('h1');
      meta.parentNode.insertBefore(n, meta.nextSibling);
    }
    n.className = 'ar-note' + (warn ? ' warn' : '');
    n.textContent = msg;
  }

  function applyIndex() {
    rtl();
    text(main.querySelector('.section-tag'), UI.indexTag);
    text(main.querySelector('h1'), UI.indexTitle);
    text(main.querySelector('.intro'), UI.indexIntro);
    text(main.querySelector('.back-link'), UI.backProfile);
    var cases = main.querySelectorAll('.case');
    return Promise.all(Array.prototype.map.call(cases, function (c) {
      var a = c.querySelector('h3 a');
      var slug = slugFrom(a && a.getAttribute('href'));
      return fetchAr(slug).then(function (t) {
        if (!t || document.documentElement.classList.contains('lang-ar') === false) return;
        text(a, t.title);
        text(c.querySelector('p'), t.description || '');
        text(c.querySelector('.src'), UI.read);
        c.setAttribute('dir', 'rtl');  // not kept: its children are restored one by one
      });
    }));
  }

  function applyArticle() {
    var slug = slugFrom(location.pathname);
    return fetchAr(slug).then(function (t) {
      if (stored() !== 'ar') return;
      rtl();
      text(main.querySelector('.back-link'), UI.backAll);
      text(main.querySelector('.sources h2'), UI.sources);
      if (!t) { note(UI.missing, true); main.removeAttribute('dir'); return; }
      var tag = main.querySelector('.section-tag');
      if (tag) {
        var stamp = tag.querySelector('.t');
        set(tag, (stamp ? stamp.outerHTML + ' ' : '') + UI.article + ' — ' + esc(t.category || ''));
      }
      text(main.querySelector('h1'), t.title);
      var meta = main.querySelector('.article-meta span:nth-child(2)');
      if (meta) { var m = /(\d+)/.exec(meta.textContent); text(meta, (m ? m[1] + ' ' : '') + UI.minRead); }
      set(main.querySelector('article.prose'), t.body);
      note(UI.note, false);
    });
  }

  function apply(ar) {
    label(ar);
    if (!ar) { restore(); return; }
    btn.classList.add('busy');
    (isIndex ? applyIndex() : applyArticle()).then(function () { btn.classList.remove('busy'); });
  }

  btn.addEventListener('click', function () {
    var ar = stored() !== 'ar';
    store(ar ? 'ar' : 'en');
    apply(ar);
  });

  if (stored() === 'ar') apply(true); else label(false);

  // a page brought back with the browser's Back button keeps its old state: match the saved choice again
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    var ar = stored() === 'ar';
    if (ar !== document.documentElement.classList.contains('lang-ar')) apply(ar);
  });
})();
