(function(){
  "use strict";
  var workerPath="/sw.js";
  var seen=new Set();
  function imageUrls(){
    var urls=[];
    document.querySelectorAll("img").forEach(function(img){
      var src=img.currentSrc||img.src||img.getAttribute("src");
      if(!src||src.indexOf("data:")===0||src.indexOf("blob:")===0)return;
      try{
        var url=new URL(src,location.href);
        if(url.origin===location.origin){urls.push(url.href);}
      }catch(e){}
    });
    return Array.from(new Set(urls));
  }
  function send(worker){
    if(!worker)return;
    var urls=imageUrls().filter(function(url){if(seen.has(url))return false;seen.add(url);return true;});
    if(urls.length)worker.postMessage({type:"NSS_PRELOAD_IMAGES",urls:urls});
  }
  function start(){
    if(!("serviceWorker" in navigator)||!window.isSecureContext)return;
    navigator.serviceWorker.register(workerPath,{scope:"/",updateViaCache:"none"}).then(function(reg){
      /* Only message an active worker. Messages sent to an installing worker can be lost during first activation. */
      if(reg.active)send(reg.active);
      navigator.serviceWorker.ready.then(function(ready){send(ready.active);});
      navigator.serviceWorker.addEventListener("controllerchange",function(){send(navigator.serviceWorker.controller);});
      if(window.MutationObserver){
        var observer=new MutationObserver(function(records){
          var added=false;
          records.forEach(function(record){record.addedNodes.forEach(function(node){
            if(node.nodeType===1&&(node.tagName==="IMG"||(node.querySelector&&node.querySelector("img"))))added=true;
          });});
          if(added)send(navigator.serviceWorker.controller||reg.active);
        });
        observer.observe(document.documentElement,{childList:true,subtree:true});
      }
      window.addEventListener("pageshow",function(){send(navigator.serviceWorker.controller||reg.active);});
    }).catch(function(error){console.warn("NSS image cache could not start:",error);});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();