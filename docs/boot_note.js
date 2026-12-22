// Classic script, so it still runs when a module fails to load. The note
// stays until the first picture is drawn and only reports stages that happened.
(()=>{
  const root=document.documentElement,note=document.querySelector('.home-boot');
  if(!note)return;
  let failed=false;
  const say=text=>{if(!failed&&!root.dataset.home3dDrawn)note.textContent=text;};
  new MutationObserver(()=>{if(root.dataset.home3dReady)say('正在準備畫面…');})
    .observe(root,{attributes:true,attributeFilter:['data-home3d-ready']});
  const slow=setTimeout(()=>say(note.textContent+'（仍在準備，請稍候）'),20000);
  // Uncaught errors target window; a module that cannot be fetched targets its script.
  addEventListener('error',event=>{
    // Browsers report a harmless late resize the same way.
    if(/^ResizeObserver loop/.test(event.message||''))return;
    if(root.dataset.home3dDrawn||(event.target!==window&&event.target?.tagName!=='SCRIPT'))return;
    say('室內場景載入失敗，請檢查網路後重新整理頁面。');
    failed=true;clearTimeout(slow);note.dataset.failed='';
  },true);
})();
