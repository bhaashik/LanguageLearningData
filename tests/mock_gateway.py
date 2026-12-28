MOCK = """
const originalFetch = window.fetch
window.calls = []
window.outcomes = []
window.fetch = async (url, options) => {
 if (!String(url).startsWith('https://fixture.invalid/')) return originalFetch(url, options)
 if (options.headers.Authorization !== 'Bearer fixture-token') return new Response('', {status:401})
 if (url.endsWith('/status')) return Response.json({model:'test-model',rpm:60})
 calls.push(JSON.parse(options.body))
 const result = outcomes.shift()
 if (result === 'hold') await new Promise((resolve,reject)=>{
   window.releaseJob=resolve
   options.signal.addEventListener('abort',()=>reject(options.signal.reason))
 })
 if (result === 429) return new Response('',{status:429,headers:{'Retry-After':'1'}})
 const wav='UklGRigAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQQAAAAAAAAA'
 return Response.json({model:'test-model',wav:result==='invalid'?'aaaa':wav})
}
"""


def connect(t):
    t.click('#connect')
    t.fill('#url', 'https://fixture.invalid')
    t.fill('#token', 'fixture-token')
    t.fill('#rpm', '60')
    t.fill('#limit', '2')
    t.select_option('#wait', '0')
    t.click('#check')
    t.wait_for_selector('#checkResult:text("Connected")')
