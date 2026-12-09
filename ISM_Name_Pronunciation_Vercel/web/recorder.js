function createRecorder({active, onChange, onBusy}) {
  const record=byId("record"),player=byId("player"),choice=byId("audio-file");
  let clip=null,storedDuration=0,hasStored=false,url="",session=null,working=false,phase="idle";
  function error(msg){byId("record-error").textContent=msg||"";}
  function status(label,secs){
    const state=byId("mic-state"),timer=byId("timer"),value=fmtTime(secs)+" / 0:30";
    if(state.textContent!==label)state.textContent=label;
    if(timer.textContent!==value)timer.textContent=value;
  }
  function refresh(){
    record.disabled=working||!active();byId("cancel-mic").hidden=phase!=="request";
    record.classList.toggle("stop",phase==="recording");
    byId("record-label").textContent=phase==="recording"?"Stop recording":clip||hasStored?"Record again":"Record my name";
    byId("record-icon").dataset.icon=phase==="recording"?"stop":"mic";
    byId("mic-panel").dataset.recording=String(phase==="recording");paintIcons();
    choice.disabled=working||phase==="recording"||!active();
    if(byId("choose-file"))byId("choose-file").disabled=choice.disabled;
    if(phase==="recording")return;
    if(working){status(phase==="request"?"Allow microphone access":"Preparing audio…",0);return;}
    status(clip?"Recording ready":hasStored?"Recording on file":"Ready to record",clip?clip.duration:storedDuration);
    paintMeter(null,clip?.samples);
  }
  function busy(value){working=value;onBusy?.(value||phase==="recording");refresh();}
  function setClip(next){
    if(url)URL.revokeObjectURL(url);url="";clip=next;player.pause();
    if(next){url=URL.createObjectURL(next.blob);player.src=url;player.hidden=false;error("");}
    else {player.removeAttribute("src");player.load();player.hidden=true;}
    refresh();onChange?.(clip);
  }
  const endSession=s=>{
    clearTimeout(s.limit);cancelAnimationFrame(s.frame);s.stream?.getTracks().forEach(t=>t.stop());
    if(s.context&&s.context.state!=="closed")s.context.close().catch(()=>{});
  };
  function animate(){
    if(!session||phase!=="recording")return;
    status("Recording…",(performance.now()-session.start)/1000);
    paintMeter(session.analyser);session.frame=requestAnimationFrame(animate);
  }
  function stop(){
    if(session?.rec?.state==="recording"){phase="processing";busy(true);session.rec.stop();}
  }
  async function begin(){
    if(!active()||working)return;
    if(phase==="recording"){stop();return;}
    error("");player.pause();
    if(!mediaDevicesAvailable()){error("This browser cannot open a microphone here. Use the recording options below.");byId("audio-help").open=true;return;}
    phase="request";busy(true);
    const s={};session=s;
    try{
      s.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true},video:false});
      if(session!==s||!active()){endSession(s);return;}
      const mime=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus","audio/webm"].find(type=>MediaRecorder.isTypeSupported?.(type));
      s.rec=new MediaRecorder(s.stream,mime?{mimeType:mime}:undefined);
      const packets=[];
      s.rec.ondataavailable=e=>{if(e.data.size)packets.push(e.data);};
      s.rec.onerror=()=>{if(session===s){s.failed=true;error("The microphone disconnected. Record again or attach an audio file.");if(s.rec.state==="recording")stop();else {endSession(s);session=null;phase="idle";busy(false);}}};
      s.rec.onstop=async()=>{
        if(session!==s){endSession(s);return;}
        endSession(s);phase="processing";busy(true);
        try{if(!s.failed){const next=await prepareAudio(new Blob(packets,{type:s.rec.mimeType}),true);if(session===s)setClip(next);}}
        catch(e){error(messageOf(e));}
        finally{if(session===s){session=null;phase="idle";busy(false);}}
      };
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(Audio){
        try{s.context=new Audio();s.analyser=s.context.createAnalyser();s.analyser.fftSize=1024;s.context.createMediaStreamSource(s.stream).connect(s.analyser);s.context.resume().catch(()=>{});}catch{}
      }
      s.rec.start(250);s.start=performance.now();phase="recording";busy(false);onBusy?.(true);animate();
      s.limit=setTimeout(stop,MAX_SECONDS*1000);
    }catch(e){
      endSession(s);if(session!==s)return;
      session=null;phase="idle";busy(false);
      if(e.name==="NotAllowedError"||e.name==="SecurityError")error("Microphone access is blocked. Allow the microphone in your browser, or use another recording option below.");
      else if(e.name==="NotFoundError")error("No microphone was found. Connect one or attach an audio file below.");
      else error("The microphone could not start. Check that it is connected and try again.");
      byId("audio-help").open=true;
    }
  }
  byId("cancel-mic").addEventListener("click",()=>{
    if(phase!=="request"||!session)return;
    const old=session;session=null;endSession(old);phase="idle";busy(false);error("Microphone request canceled. You can try again or choose another recording option.");byId("audio-help").open=true;
  });
  record.addEventListener("click",begin);
  byId("choose-file")?.addEventListener("click",()=>choice.click());
  choice.addEventListener("change",async()=>{
    const file=choice.files?.[0];choice.value="";if(!file||working||phase==="recording"||!active())return;
    error("");phase="processing";busy(true);
    try{setClip(await prepareAudio(file));}catch(e){error(messageOf(e));}
    finally{phase="idle";busy(false);}
  });
  window.addEventListener("pagehide",()=>{if(session){const old=session;session=null;if(old.rec?.state==="recording")old.rec.stop();endSession(old);}if(url)URL.revokeObjectURL(url);});
  window.addEventListener("resize",()=>{if(!session)paintMeter(null,clip?.samples);});
  return {get clip(){return clip;},get running(){return working||phase==="recording";},setClip,refresh,error,
    setStored(duration){hasStored=Number.isFinite(duration)&&duration>0;storedDuration=duration||0;refresh();}};
}
