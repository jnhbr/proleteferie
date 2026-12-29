const C='proleteferie-v41';
const F=['./','index.html','config.js','katalog.js','reise.js','games.js','abgleich.js','reise.css','manifest.json','icon-192.png','apple-touch-icon.png',
  'img/bier.jpg','img/gin.jpg','img/espresso.jpg','img/aperol.jpg','img/essen.jpg','img/uber.jpg','img/unterkunft.jpg','img/flug.jpg','img/auschwitz.jpg','img/jass.jpg','img/geld.jpg','img/jass/rosen.webp?2','img/jass/eicheln.webp?2','img/jass/schellen.webp?2','img/jass/schilten.webp?2','../proletegames/beni.webp?2'];
// Firebase-Bausteine (feste Version) auf dem Handy behalten: Start klappt auch bei schlechtem Netz
const FB=['app','firestore'].map(f=>`https://www.gstatic.com/firebasejs/10.12.0/firebase-${f}-compat.js`);
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all([...F.map(f=>c.add(f).catch(()=>{})),...FB.map(u=>fetch(new Request(u,{mode:'no-cors'})).then(r=>c.put(u,r)).catch(()=>{}))])));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('proleteferie-')&&x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  if(e.request.method==='GET'&&FB.includes(e.request.url)){
    e.respondWith(caches.open(C).then(c=>c.match(e.request.url).then(m=>m||fetch(e.request).then(r=>{c.put(e.request.url,r.clone());return r}))));return;
  }
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.location.origin))return;
  // Netz zuerst (GitHub Pages cacht 10 Min.), offline aus dem Cache
  const img=e.request.destination==='image';
  e.respondWith(caches.open(C).then(c=>fetch(e.request,img?{}:{cache:'no-cache'}).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>c.match(e.request,{ignoreSearch:true}))));
});
