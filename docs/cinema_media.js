// Local output only. PNG is already compressed, so use ZIP method 0.
const table=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
export async function archive(frames){
  const data=[], directory=[];
  let offset=0,size=0;
  for(const [index,frame] of frames.entries()){
    const name=new TextEncoder().encode(String(index+1).padStart(5,'0')+'.png');
    let crc=-1;
    for(const b of new Uint8Array(await frame.arrayBuffer())) crc=(crc>>>8)^table[(crc^b)&255];
    function header(central){
      const bytes=new Uint8Array(central?46:30), v=new DataView(bytes.buffer);
      v.setUint32(0,central?0x02014b50:0x04034b50,true);
      if(central){v.setUint16(4,20,true);v.setUint32(42,offset,true);}
      const p=central?6:4;
      v.setUint16(p,20,true);v.setUint16(p+8,33,true);
      v.setUint32(p+10,~crc,true);
      v.setUint32(p+14,frame.size,true);v.setUint32(p+18,frame.size,true);
      v.setUint16(p+22,name.length,true);
      return bytes;
    }
    data.push(header(false),name,frame);
    directory.push(header(true),name);
    offset+=30+name.length+frame.size;size+=46+name.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  for(const i of [8,10])end.setUint16(i,frames.length,true);
  end.setUint32(12,size,true);end.setUint32(16,offset,true);
  return new Blob([...data,...directory,end],{type:'application/zip'});
}
export function png(canvas){
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG 編碼失敗')),'image/png'));
}
export async function save(blob,name){
  const file=new File([blob],name,{type:blob.type});
  try{
    if(navigator.canShare?.({files:[file]})&&navigator.share){
      await navigator.share({files:[file]});return;
    }
  }catch(e){if(e.name==='AbortError')return;}
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download=name;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}

export function recorder(surface,duration,onError){
  let stream;
  try{
    const mimeType=['video/webm;codecs=vp8','video/webm'].find(m=>globalThis.MediaRecorder?.isTypeSupported(m));
    if(mimeType&&surface.captureStream){
      stream=surface.captureStream(24);
      const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:2500000});
      const chunks=[];
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      let failed=false;
      const result=new Promise(resolve=>{
        rec.onstop=()=>{
          stream.getTracks().forEach(t=>t.stop());
          resolve(!failed&&chunks.length?new Blob(chunks,{type:'video/webm'}):null);
        };
      });
      rec.onerror=()=>{failed=true;onError();};
      rec.start(2000);
      return {format:'WebM',tick(){},stop(){
        if(rec.state!=='inactive')rec.stop();
        return result;
      }};
    }
  }catch{stream?.getTracks().forEach(t=>t.stop());}
  // Bound memory on tablets. Keep one encode in flight and stop before 96 MiB.
  const frames=[];
  let next=0,pending,bytes=0;
  return {format:'PNG ZIP',tick(t){
    if(t<next||pending)return;
    next=t+duration/180;
    pending=png(surface).then(blob=>{
      frames.push(blob);bytes+=blob.size;
      if(bytes>=96*1024*1024)onError();
    }).catch(onError).finally(()=>{pending=null;});
  },async stop(){await pending;return frames.length?archive(frames):null;}};
}
