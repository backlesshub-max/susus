"use strict";
const CACHE_NAME="nss-image-cache-v1";
const MAX_AGE=2*60*60*1000;
const IMAGE_EXT=/\.(?:avif|gif|jpe?g|png|svg|webp)(?:$|[?#])/i;
function fresh(response){
  if(!response)return false;
  const saved=Number(response.headers.get("x-nss-cached-at")||0);
  return saved>0&&Date.now()-saved<MAX_AGE;
}
async function stamped(response){
  const headers=new Headers(response.headers);
  headers.set("x-nss-cached-at",String(Date.now()));
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers:headers});
}
async function save(cache,request,response){
  if(!response||!response.ok||response.type==="opaque")return;
  try{await cache.put(request,await stamped(response.clone()));}catch(error){/* quota or unsupported response: keep the network response usable */}
}
async function getImage(request){
  const cache=await caches.open(CACHE_NAME);
  const hit=await cache.match(request);
  if(fresh(hit))return hit;
  if(hit)await cache.delete(request);
  const response=await fetch(request,{cache:"reload"});
  await save(cache,request,response);
  return response;
}
async function preload(urls){
  const queue=urls.filter(function(value){
    try{const url=new URL(value,self.location.origin);return url.origin===self.location.origin&&IMAGE_EXT.test(url.pathname);}
    catch(error){return false;}
  });
  let cursor=0;
  async function runner(){
    while(cursor<queue.length){
      const url=queue[cursor++];
      try{
        const request=new Request(url,{method:"GET",credentials:"same-origin"});
        const cache=await caches.open(CACHE_NAME);
        const hit=await cache.match(request);
        if(fresh(hit))continue;
        if(hit)await cache.delete(request);
        const response=await fetch(request,{cache:"default"});
        await save(cache,request,response);
      }catch(error){/* A failed prefetch must never prevent the page from rendering. */}
    }
  }
  await Promise.all([runner(),runner()]);
}
async function cleanExpired(){
  const names=await caches.keys();
  for(const name of names){
    if(name.indexOf("nss-image-cache-")!==0||name===CACHE_NAME)continue;
    await caches.delete(name);
  }
  const cache=await caches.open(CACHE_NAME);
  const requests=await cache.keys();
  for(const request of requests){
    const response=await cache.match(request);
    if(!fresh(response))await cache.delete(request);
  }
}
self.addEventListener("install",function(event){event.waitUntil(self.skipWaiting());});
self.addEventListener("activate",function(event){event.waitUntil((async function(){await cleanExpired();await self.clients.claim();})());});
self.addEventListener("message",function(event){
  if(!event.data||event.data.type!=="NSS_PRELOAD_IMAGES")return;
  event.waitUntil(preload(Array.isArray(event.data.urls)?event.data.urls:[]));
});
self.addEventListener("fetch",function(event){
  const request=event.request;
  if(request.method!=="GET"||request.destination!=="image")return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||!IMAGE_EXT.test(url.pathname))return;
  event.respondWith(getImage(request));
});