"use strict";
const byId = (id) => document.getElementById(id);
const SAMPLE_RATE = 16000;
const MAX_SECONDS = 30;
const MAX_WAV = 44 + SAMPLE_RATE * 2 * MAX_SECONDS;
const fmtTime = (seconds) => "0:" + String(Math.min(30, Math.max(0, Math.floor(seconds)))).padStart(2, "0");
const mediaDevicesAvailable = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
function drawCanvas(canvas, draw) {
  if (!canvas) return;
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const scale = Math.min(3, window.devicePixelRatio || 1);
  const width = Math.round(box.width * scale), height = Math.round(box.height * scale);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, box.width, box.height);
  draw(ctx, box.width, box.height);
}
const iconPaths = {
  person:"M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  card:"M3 5h18v14H3z M10.3 10a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0 M5.8 15.4q2.6-3.8 5.2 0 M14 9h4 M14 13h4",
  mic:"M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5.5 10.8a6.5 6.5 0 0 0 13 0 M12 17.5v4 M8.5 21.5h7",
  lock:"M6 10h12v10H6z M8.5 10V7a3.5 3.5 0 0 1 7 0v3 M12 14v2",
  check:"M4 12.5l5 5L20 6.5", sound:"M3 10v4 M7.5 7v10 M12 4v16 M16.5 8v8 M21 10v4",
  stop:"M6 6h12v12H6z", download:"M12 3v12 M7 11l5 5 5-5 M4 17v4h16v-4",
  upload:"M12 16V4 M7 9l5-5 5 5 M4 17v4h16v-4", book:"M3 5q4-1.5 9 1 5-2.5 9-1v14q-5-1.5-9 1-5-2.5-9-1z M12 6v14"
};
function paintIcons() {
  document.querySelectorAll("canvas[data-icon]").forEach(el => {
    const path = iconPaths[el.dataset.icon]; if (!path) return;
    drawCanvas(el,(c,w,h) => {c.scale(w/24,h/24);c.lineWidth=1.7;c.strokeStyle=getComputedStyle(el).color;c.lineJoin="round";c.lineCap="round";c.stroke(new Path2D(path));});
  });
}
function paintHero() {
  drawCanvas(byId("hero-art"),(c,w,h) => {
    const middle = h*.53;
    const amp = (t) => h*(.08+.37*Math.exp(-Math.pow((t-.48)/.28,2))+.10*Math.exp(-Math.pow((t-.95)/.16,2)));
    const path = (n) => {
      c.beginPath();
      for(let x=-1;x<=w+1;x+=1.7){
        const t=x/w, phase=Math.PI*(4.15*t-.43);
        const y=middle+amp(t)*(Math.sin(phase+n*.064)*(.73+.21*Math.sin(Math.PI*t))+.18*Math.sin(phase*1.86-n*.035))+n*(h*.0054);
        if(x===-1)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.stroke();
    };
    const fade=c.createLinearGradient(0,0,w,0);
    fade.addColorStop(0,"rgba(222,194,111,0)");fade.addColorStop(.16,"rgba(194,181,107,.58)");fade.addColorStop(.55,"rgba(245,208,115,.95)");fade.addColorStop(1,"rgba(232,201,116,.64)");
    c.strokeStyle=fade;c.lineWidth=1.25;for(let i=-14;i<=14;i++)path(i);
  });
}
function paintMeter(analyser, clip) {
  drawCanvas(byId("wave"),(c,w,h) => {
    const n=Math.max(26,Math.floor(w/5));const step=w/n;let data;
    if(analyser){data=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(data);}
    c.lineWidth=Math.min(2.4,step*.48);c.lineCap="round";c.strokeStyle=data?"#a44a31":clip?"#407655":"#92ae99";
    for(let i=0;i<n;i++){
      let a=1.0;
      if(data){const j=Math.floor(i*data.length/n),end=Math.floor((i+1)*data.length/n);for(let k=j;k<end;k++)a=Math.max(a,Math.abs(data[k]-128)*h/108);}
      else if(clip){const begin=Math.floor(i*clip.length/n),end=Math.floor((i+1)*clip.length/n);let peak=0;for(let k=begin;k<end;k+=Math.max(1,Math.floor((end-begin)/75)))peak=Math.max(peak,Math.abs(clip[k]));a=Math.max(1,Math.min(h*.45,peak*h*.60));}
      c.beginPath();c.moveTo((i+.5)*step,h/2-a);c.lineTo((i+.5)*step,h/2+a);c.stroke();
    }
  });
}
function wavBlob(samples){
  const bytes=new ArrayBuffer(44+samples.length*2),v=new DataView(bytes);
  const put=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
  put(0,"RIFF");v.setUint32(4,bytes.byteLength-8,true);put(8,"WAVE");put(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,SAMPLE_RATE,true);v.setUint32(28,SAMPLE_RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,"data");v.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){const s=Math.min(1,Math.max(-1,samples[i]));v.setInt16(44+i*2,Math.round(s*(s<0?32768:32767)),true);}
  return new Blob([bytes],{type:"audio/wav"});
}
function parseWav(bytes){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<44+8000||bytes.byteLength>MAX_WAV||(bytes.byteLength-44)%2)throw new Error("Choose a recording between a quarter of a second and 30 seconds.");
  const v=new DataView(bytes),tag=(n)=>String.fromCharCode(...new Uint8Array(bytes,n,4));
  if(tag(0)!=="RIFF"||tag(8)!=="WAVE"||tag(12)!=="fmt "||tag(36)!=="data"||v.getUint32(4,true)!==bytes.byteLength-8||v.getUint32(16,true)!==16||v.getUint16(20,true)!==1||v.getUint16(22,true)!==1||v.getUint32(24,true)!==SAMPLE_RATE||v.getUint32(28,true)!==SAMPLE_RATE*2||v.getUint16(32,true)!==2||v.getUint16(34,true)!==16||v.getUint32(40,true)!==bytes.byteLength-44)throw new Error("This file could not be read as a voice recording.");
  const count=(bytes.byteLength-44)/2;
  const samples=new Float32Array(count);for(let i=0;i<count;i++)samples[i]=v.getInt16(44+2*i,true)/32768;
  return {blob:new Blob([bytes],{type:"audio/wav"}),samples,duration:count/SAMPLE_RATE};
}
async function prepareAudio(file,fromMicrophone=false){
  if(!file||file.size<1||file.size>12000000)throw new Error("Choose an audio file smaller than 12 MB.");
  const bytes=await file.arrayBuffer();
  try{return parseWav(bytes);}catch{}
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline)throw new Error("Open the form in a current version of Chrome, Edge, Safari, or Firefox to record audio.");
  let decoded;
  try{decoded=await new Offline(1,1,SAMPLE_RATE).decodeAudioData(bytes);}catch{throw new Error("This audio format could not be read. Try a WAV, MP3, or M4A file.");}
  if(!Number.isFinite(decoded.duration)||decoded.duration<.25)throw new Error("That clip is too short. Record your full name and try again.");
  if(!fromMicrophone&&decoded.duration>30.05)throw new Error("Choose an audio clip that is 30 seconds or shorter.");
  const count=Math.min(SAMPLE_RATE*MAX_SECONDS,Math.round(decoded.duration*SAMPLE_RATE));
  const offline=new Offline(1,count,SAMPLE_RATE),source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start();
  const rendered=await offline.startRendering(),samples=rendered.getChannelData(0);
  return {blob:wavBlob(samples),samples,duration:samples.length/SAMPLE_RATE};
}
const toBase64 = blob => new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]);r.onerror=()=>reject(new Error("The recording could not be read. Try again."));r.readAsDataURL(blob);});
function fromBase64(s){const raw=atob(s);return Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer;}
function messageOf(error){return (error && error.message?String(error.message):"Please try again.").replace(/^(?:Exception|Error):\s*/,"");}
function downloadBlob(blob,name){const href=URL.createObjectURL(blob),link=document.createElement("a");link.href=href;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),60000);}
