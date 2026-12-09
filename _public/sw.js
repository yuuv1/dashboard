/* EdgeControl / Edge Print SW — não intercepta o PWA financeiro. */
const CACHE='edgecontrol-v6';
const FINANCE_PATH=new URL('./financeiro/',self.location.href).pathname;
/* Casca do EdgeControl. O financeiro tem service worker e cache próprios. */
const CORE=[
  './',
  './index.html',
  './edgecontrol-glass-v2.html',
  './edge-print/index.html',
  './manifest.webmanifest',
  './vendor/supabase.min.js',
  './vendor/chart.umd.min.js',
  './supabase/runtime-config.js',
  './supabase/app-sync.js',
  './icones-app/icon-192.png',
  './icones-app/icon-512.png'
];
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    try{
      const c=await caches.open(CACHE);
      await Promise.all(CORE.map(url=>c.add(new Request(url,{cache:'reload'})).catch(()=>{})));
    }catch(_){/* sem cache o app continua abrindo pela rede */ }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  try{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE&&k.indexOf('edgecontrol-')===0).map(k=>caches.delete(k)));
  }catch(_){/* nada a limpar */ }
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin){
    e.respondWith(fetch(req));
    return;
  }
  /* Este caminho pertence exclusivamente ao PWA financeiro. Deixar o evento
     seguir sem respondWith evita cache/fallback cruzado entre os aplicativos. */
  if(url.pathname.startsWith(FINANCE_PATH)) return;
  /* Dados padr�o do EdgeControl n�o devem inflar o Cache Storage. */
  if(url.pathname.indexOf('/dados/')!==-1){
    e.respondWith(fetch(req));
    return;
  }
  /* Navegações na raiz (/ e /index.html) devem sempre ir para a rede, para que
     o index.html redirecione para o Controle Financeiro (app principal).
     Nunca servem cache do EdgeControl como ponto de entrada. */
  if(req.mode==='navigate' && (url.pathname==='/' || url.pathname.endsWith('/index.html') || url.pathname==='')){
    e.respondWith(fetch(req));
    return;
  }

  e.respondWith((async()=>{
    try{
      const net=await fetch(req);
      if(net&&net.ok){
        try{
          const c=await caches.open(CACHE);
          await c.put(req,net.clone());
        }catch(_){/* falha de cache não invalida resposta online */ }
      }
      return net;
    }catch(_){
      try{
        const c=await caches.open(CACHE);
        const cached=await c.match(req);
        if(cached) return cached;
        if(req.mode==='navigate'){
          const base=new URL('./',self.location.href).pathname;
          const isRoot=url.pathname===base||url.pathname===base+'index.html';
          const shell=isRoot
            ? ((await c.match('./index.html'))||(await c.match('./'))||(await c.match('./edgecontrol-glass-v2.html')))
            : ((await c.match('./edgecontrol-glass-v2.html'))||(await c.match('./index.html'))||(await c.match('./')));
          if(shell) return shell;
        }
      }catch(_){/* armazenamento pode também falhar offline */ }
      return new Response('Offline',{status:503,statusText:'Service Unavailable'});
    }
  })());
});
