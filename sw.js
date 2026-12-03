// Offline cache for the forms site. The cache name carries the version: bump it to refresh phones.
// build 03 Dec 16:28 (this line makes every publish a new service worker, so phones update)
const C='ain-forms-v1.3-19-test';const F=["./", "index.html", "manifest.webmanifest", "request/", "request/index.html", "request/manifest.webmanifest", "patient/", "patient/index.html", "patient/manifest.webmanifest", "js/pdf-lib.min.js", "js/norm.js", "js/fill.js", "js/send.js", "forms/AIN-JC.pdf", "forms/AIN-AG.pdf", "forms/AIN-CD.pdf", "forms/AIN-RQ.pdf", "icon-192.png", "icon-512.png"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r;}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));});
