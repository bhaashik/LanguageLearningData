const cache='language-learning-data-25'
const assets=['video-batch.js','video.js','malayalam.ttf','devanagari.ttf','course-audio.js','production.html','production.css','production.js','production-ui.js','timeline.js','vocabulary-ai.js','vocabulary.html','vocabulary.css','vocabulary.js','vocabulary-data.js','collections.js','sounds.html','sounds.js','publish.js','sounds-plan.json','approved-pack.js','./','index.html','style.css','app.js','compatibility.js','generation.js','firebase-client.js','firebase-tasks.js','studio.js','split.js','playlist.js','tasks.js','review.js','waveform.js','media.js','zip.js','data.json','app.webmanifest','192.png','512.png','tracing-guides.json','practice.zip']
self.oninstall=e=>e.waitUntil((async()=>{
 const storage=await caches.open(cache)
 await storage.addAll(assets)
 const data=await (await storage.match('data.json')).json()
 await storage.addAll(Object.values(data.plans).flatMap(p=>[p.key+'.zip','test-audio/'+p.key+'.zip']))
})())
self.onfetch=e=>e.request.method==="GET"&&e.request.url.startsWith(self.registration.scope)&&e.respondWith(caches.open(cache).then(async storage=>await storage.match(e.request)||fetch(e.request)))
