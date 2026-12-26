// Classic script, so it still runs when a module fails to load. The note
// stays until the first picture is drawn and only reports stages that happened.
(()=>{
  const root=document.documentElement,note=document.querySelector('.home-boot');
  if(!note)return;
  let failed=false,retrying=false,used=false;
  // A module that failed stays failed until the page is loaded again, so that is done once by itself.
  // The mark is kept until a picture is drawn: no mark (or nowhere to keep it), no loop.
  const KEY='home3d-boot-retry';
  const retriable=()=>{try{
    if(sessionStorage.getItem(KEY))return false;
    sessionStorage.setItem(KEY,'1');return sessionStorage.getItem(KEY)==='1';
  }catch{return false;}};
  for(const type of ['pointerdown','keydown'])addEventListener(type,()=>{used=true;},true);
  const say=text=>{if(!failed&&!root.dataset.home3dDrawn)note.textContent=text;};
  new MutationObserver(()=>{
    if(root.dataset.home3dDrawn){try{sessionStorage.removeItem(KEY);}catch{}}
    else if(root.dataset.home3dReady)say('正在準備畫面…');
  }).observe(root,{attributes:true,attributeFilter:['data-home3d-ready','data-home3d-drawn']});
  const slow=setTimeout(()=>say(note.textContent+'（仍在準備，請稍候）'),20000);
  // Uncaught errors target window; a module that cannot be fetched targets its script.
  addEventListener('error',event=>{
    // Browsers report a harmless late resize the same way.
    if(/^ResizeObserver loop/.test(event.message||''))return;
    if(root.dataset.home3dDrawn||(event.target!==window&&event.target?.tagName!=='SCRIPT'))return;
    if(retrying)return;
    const give=()=>{
      retrying=false;failed=false;
      say('室內場景載入失敗，請檢查網路後重新整理頁面。');
      failed=true;note.dataset.failed='';
    };
    clearTimeout(slow);
    if(failed||used||!retriable())return give();
    say('載入不完整，正在再試一次…');
    retrying=failed=true;
    setTimeout(()=>{
      if(root.dataset.home3dDrawn)return;
      if(used)give();else location.reload();
    },1500);
  },true);
})();
