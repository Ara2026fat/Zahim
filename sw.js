/* ═══════════════════════════════════════════════════════════════
   زاحِم — عاملُ الخدمة
   ═══════════════════════════════════════════════════════════════
   قاعدةُ التحديث
   ───────────────────────────────────────────────────────────────
   صفحاتُ التصفّح تُطلب من الشبكة أوّلًا، والذاكرةُ احتياطٌ عند
   الانقطاع — فلا تعلق على نسخةٍ قديمةٍ ولو نسيتَ رفعَ الرقم.

   ورقمُ الإصدار يُختم آليًّا عند كلِّ بناء — لا يُحرَّر بيدٍ ولا يُنسى.
   فكلُّ نشرةٍ تحمل ختمًا جديدًا يُبطل القديمَ كلَّه ويُنظّف مخازنَه.

   وخطوطُ المصحف في مخزنٍ اسمُه ثابتٌ لا يتبدّل مع الإصدارات،
   فرفعُ الرقم لا يُسقطها ولا يُعيد تنزيلَ ميغاباتٍ بلا حاجة.
   ═══════════════════════════════════════════════════════════════ */

/* الختمُ يُقرأ من رابط التسجيل: sw.js?v=<الختم> في index.html.
   فتبدّلُ الرابط وحدَه يُلزم المتصفّحَ بجلبِ نسخةٍ جديدةٍ وتفعيلها،
   ولا يحتاج هذا الملفُّ إلى تحرير ولا إلى رفعٍ بعد اليوم. */
const VERSION = (function(){
  try{ return new URL(self.location.href).searchParams.get('v') || 'zahim-v2'; }
  catch(e){ return 'zahim-v2'; }
})();
const stampOf = t => ((t.match(/ZAHIM_STAMP\s*=\s*'([^']+)'/) || [])[1]) || '';
const SHELL   = VERSION + '-shell';
const RUNTIME = VERSION + '-runtime';

/* مخزنُ المصحف والخطوط: اسمُه ثابتٌ عمدًا فلا يُمحى مع تبديل
   الإصدار. ارفع رقمَه وحدَه إن تبدّل مصدرُ الخطوط أو الرسم. */
const QURAN = 'zahim-quran-v1';

/* ما يبقى بعد التفعيل — وما سواه يُمحى */
const KEEP = [SHELL, RUNTIME, QURAN, 'zahim-cloud'];

/* ما يُحفظ عند التثبيت. أبقِ القائمة قصيرة: كلُّ إخفاقٍ هنا
   يُفشل التثبيت كلَّه. */
const SHELL_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

/* ═══ التثبيت ═══ */
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    /* addAll يسقط كلُّه بسقوط واحد، فنضيف كلًّا على حدة */
    await Promise.all(SHELL_URLS.map(u =>
      cache.add(new Request(u, { cache: 'reload' })).catch(() => {})
    ));
    /* لا ننتظر إغلاق كلّ الألسنة: النسخةُ الجديدة تحلّ فورًا */
    await self.skipWaiting();
  })());
});

/* ═══ التفعيل: تُمحى مخازنُ الإصدارات السابقة، ويبقى المصحف ═══ */
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(k => !KEEP.includes(k)).map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

/* ═══ الجلب ═══ */
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  /* ١. صفحاتُ التصفّح: التطبيقُ يفتح فورًا من الذاكرة، ويتجدّد في الخلفية.
        كان الفتحُ ينتظر الشبكة كلَّ مرّة فيبدو زاحِم صفحةً تُحمَّل لا تطبيقًا.
        الآن: النسخةُ المحفوظةُ تُعرَض في الحال، وأحدثُ نسخةٍ تُجلَب وتُحفظ
        للفتحة التالية (أوّل فتحٍ بلا ذاكرةٍ يأتي من الشبكة كالمعتاد). */
  if (req.mode === 'navigate') {
    const isIntro = /\/(intro|privacy)(\.html)?$/.test(url.pathname);   // صفحاتٌ مستقلّة: لا تُقدَّم لها نسخةُ التطبيق المحفوظة
    event.respondWith((async () => {
      const cache = await caches.open(SHELL);
      if (isIntro) {
        try { return await fetch(req); }
        catch (e) { return (await caches.match(req)) || (await caches.match('./index.html')) || Response.error(); }
      }
      const cached = await cache.match('./index.html');
      const before = cached ? cached.clone() : null;   /* نسخةٌ للمقارنة قبل أن يُستهلك الجسم */
      const refresh = fetch(req.url, { cache: 'no-cache' }).then(async res => {
        if (res && res.ok) {
          const fresh = res.clone();
          await cache.put('./index.html', res.clone());
          /* نُخبر الصفحةَ المفتوحة بوجود نسخةٍ أحدث — مرّةً لكلّ ختمٍ جديد، بعد أن صارت محفوظةً فعلًا */
          try {
            if (before) {
              const [a, b] = await Promise.all([before.text(), fresh.text()]);
              const sa = stampOf(a), sb = stampOf(b);
              if (sb && sa !== sb) {
                const all = await self.clients.matchAll({ type: 'window' });
                all.forEach(c => c.postMessage({ type: 'zahim-new-version', stamp: sb }));
              }
            }
          } catch (e) {}
        }
        return res;
      }).catch(() => null);
      if (cached) { event.waitUntil(refresh); return cached; }
      return (await refresh) || Response.error();
    })());
    return;
  }

  /* ٢. المصحفُ وخطوطُه: الذاكرةُ أوّلًا. لا تتبدّل، وحجمُها كبير.
        ومخزنُها مستقلٌّ عن الإصدار فتنجو من كلّ نشرة. */
  const isQuran =
    url.hostname.includes('githubusercontent.com') ||
    url.hostname.includes('jsdelivr.net') ||
    url.hostname.includes('fonts.gstatic.com');

  if (isQuran) {
    event.respondWith((async () => {
      const hit = await caches.match(req, { cacheName: QURAN });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.status === 200) {
          const cache = await caches.open(QURAN);
          cache.put(req, res.clone());
        }
        return res;
      } catch (e) {
        /* قد تكون محفوظةً في مخزنٍ قديمٍ قبل هذا التقسيم */
        return (await caches.match(req)) || Response.error();
      }
    })());
    return;
  }

  /* ٣. ما بقي من أصولنا: الذاكرةُ أوّلًا مع تحديثٍ صامتٍ في الخلفيّة،
        فيُعرض السريعُ ويُحدَّث للمرّة القادمة. */
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      const net = fetch(req).then(res => {
        if (res && res.status === 200) {
          caches.open(RUNTIME).then(c => c.put(req, res.clone()));
        }
        return res;
      }).catch(() => hit || Response.error());
      return hit || net;
    })());
  }
});

/* ═══ للطوارئ: تفريغُ كلّ المخازن من وحدة التحكّم ═══
     navigator.serviceWorker.controller.postMessage('zahim-purge');   */
self.addEventListener('message', event => {
  if (event.data === 'zahim-purge') {
    event.waitUntil(
      caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
    );
  }
});


/* ═══ إشعاراتُ الصلاة (اختياريّة — تعمل فقط لمن اشترك بموافقته) ═══
   الدفعُ يُوقظ العاملَ بلا حمولة؛ فيسأل الخدمةَ أيَّ صلاةٍ حان وقتُها ويعرض إشعارًا هادئًا. */
self.addEventListener('message', event => {
  const d = event.data;
  if (d && d.type === 'zahim-cloud-cfg' && d.api && d.id) {
    event.waitUntil(caches.open('zahim-cloud').then(c =>
      c.put('/__zahim_cloud_cfg', new Response(JSON.stringify({ api: d.api, id: d.id })))));
  }
});

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let title = 'حان وقتُ الصلاة', body = 'قُم إلى صلاتِك — أرِحنا بها يا بلال';
    try {
      const hit = await (await caches.open('zahim-cloud')).match('/__zahim_cloud_cfg');
      if (hit) {
        const cfg = await hit.json();
        const r = await fetch(cfg.api + '/api/next?id=' + encodeURIComponent(cfg.id));
        const j = await r.json();
        if (j && j.ok && j.name) {
          title = 'حان وقتُ صلاةِ ' + j.name;
          const who = typeof j.who === 'string' ? j.who.trim().slice(0, 40) : '';
          if (who) body = 'يا ' + who + '، قُم إلى صلاتِك — أرِحنا بها يا بلال';
        }
      }
    } catch (e) {}
    await self.registration.showNotification(title, {
      body, tag: 'zahim-prayer', renotify: true, requireInteraction: true, vibrate: [220, 120, 220, 120, 400], lang: 'ar', dir: 'rtl',
      icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: './' }
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) return c.focus(); }
    return clients.openWindow('./');
  })());
});
