"use strict";
self.addEventListener("install",function(event){
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate",function(event){
  event.waitUntil((async function(){
    const names=await caches.keys();
    await Promise.all(names.filter(function(name){return name.indexOf("nss-image-cache-")===0;}).map(function(name){return caches.delete(name);}));
    await self.registration.unregister();
    const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    await Promise.all(clients.map(function(client){return client.navigate(client.url);}));
  })());
});
