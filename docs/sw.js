const cache='language-learning-data-1'
const assets=['./','index.html','style.css','app.js','tasks.js','zip.js','data.json','app.webmanifest','192.png','512.png','tracing-guides.json','practice.zip']
self.oninstall=e=>e.waitUntil((async()=>{
 const storage=await caches.open(cache)
 await storage.addAll(assets)
 const data=await (await storage.match('data.json')).json()
 await storage.addAll(Object.values(data.plans).map(p=>p.key+'.zip'))
})())
self.onfetch=e=>e.respondWith(caches.open(cache).then(async storage=>await storage.match(e.request)||fetch(e.request)))
