/* Turns the finished card into a short vertical video, on the visitor's own device. Nothing is uploaded.
   PetVideo.frame(g,t,d) draws one moment; PetVideo.make(d,progress) returns an MP4 blob. */
(function(root){
  'use strict';
  var W=1080, H=1920, FPS=30, A=1.5, B=2.25, END=6.5, FONT='"Inter Tight",Inter,Arial,sans-serif';
  function clamp(x){ return x<0?0:x>1?1:x; }
  function ease(x){ x=clamp(x); return x*x*(3-2*x); }
  function pop(x){ x=clamp(x); return 1-Math.exp(-6*x)*Math.cos(9*x)*(1-x); }
  function mid(v,a,b){ return Math.min(b,Math.max(a,v)); }
  /* Fill a window with a photo, centered on the pet. */
  function cover(g,im,x,y,w,h,at){ var k=Math.max(w/im.width,h/im.height), sw=w/k, sh=h/k; g.drawImage(im,mid(at.x+at.w/2-sw/2,0,im.width-sw),mid(at.y+at.h*.42-sh/2,0,im.height-sh),sw,sh,x,y,w,h); }
  /* The opening shot: the whole pet in view. A wide photo sits on a soft copy of itself. */
  function opening(g,d,z){
    var im=d.src, at=d.at, full=Math.max(W/im.width,H/im.height), k=Math.max(W/im.width,Math.min(full,W*.98/at.w)), w=im.width*k, h=im.height*k;
    if(h<H-1){
      if(!d.soft){ var c=document.createElement('canvas'), c2=document.createElement('canvas'); c.width=9; c.height=16; c2.width=54; c2.height=96; var a=c.getContext('2d'), b=c2.getContext('2d'); a.imageSmoothingQuality=b.imageSmoothingQuality='high'; cover(a,im,0,0,9,16,at); b.drawImage(c,0,0,54,96); b.fillStyle='rgba(20,20,20,.35)'; b.fillRect(0,0,54,96); d.soft=c2; }
      g.drawImage(d.soft,0,0,W,H);
    }
    g.save(); g.translate(W/2,H/2); g.scale(z,z); g.translate(-W/2,-H/2);
    g.drawImage(im,mid(W/2-(at.x+at.w/2)*k,W-w,0),h>=H?mid(H*.5-(at.y+at.h*.45)*k,H-h,0):(H-h)/2,w,h); g.restore();
  }
  function caption(g,t,y){
    if(!t){ return; } g.textAlign='center'; g.textBaseline='middle'; var px=78, rows=t.split('|');
    do{ g.font='800 '+px+'px '+FONT; if(Math.max.apply(null,rows.map(function(r){ return g.measureText(r).width; }))<=860){ break; } px-=2; }while(px>34);
    rows.forEach(function(r,i){ var w=g.measureText(r).width+68, h=px*1.42, yy=y+i*(h-3); g.fillStyle='#fff'; g.beginPath(); g.roundRect(W/2-w/2,yy,w,h,24); g.fill(); });
    g.fillStyle='#202124'; rows.forEach(function(r,i){ var h=px*1.42; g.fillText(r,W/2,y+i*(h-3)+h/2+px*.04); });
  }
  function photoCard(g,d){ g.fillStyle='#fff'; g.fillRect(-320,-400,640,800); cover(g,d.src,-292,-372,584,624,d.at); g.fillStyle='#202124'; g.textAlign='center'; g.textBaseline='middle'; var px=68; do{ g.font='700 '+px+'px '+FONT; px-=2; }while(g.measureText(d.name).width>560&&px>24); g.fillText(d.name,0,326); }
  function backCard(g){
    g.fillStyle='#d9481f'; g.fillRect(-320,-400,640,800); g.strokeStyle='#fff'; g.lineWidth=8; g.beginPath(); g.roundRect(-294,-374,588,748,26); g.stroke(); g.fillStyle='#fff';
    [[0,46,92],[-122,-50,44],[-44,-116,48],[44,-116,48],[122,-50,44]].forEach(function(p){ g.beginPath(); g.arc(p[0],p[1],p[2],0,7); g.fill(); });
  }
  /* Where the finished card sits: as wide as it can be, clear of the buttons the apps draw on top. */
  function seat(d){ var k=Math.min(960/d.full.width,1200/d.full.height), w=d.full.width*k, h=d.full.height*k; return {x:(W-w)/2,y:300+(1200-h)/2,w:w,h:h,k:k}; }
  function frame(g,t,d){
    var s=seat(d), i;
    g.globalAlpha=1; g.imageSmoothingQuality='high';
    if(t<A&&!d.place){ opening(g,d,1+.05*t/A); }
    else {
      g.fillStyle=d.color; g.fillRect(0,0,W,H);
      var z=t<B?1:1+.03*ease((t-B)/(END-B));
      g.save(); g.translate(W/2,s.y+s.h/2); g.scale(z,z); g.translate(-W/2,-s.y-s.h/2);
      g.save(); g.beginPath(); g.roundRect(s.x,s.y,s.w,s.h,28); g.clip();
      if(t>=B+.5){ g.drawImage(d.full,s.x,s.y,s.w,s.h); } else { g.drawImage(d.empty,s.x,s.y,s.w,s.h); } g.restore();
      if(t>=B&&t<B+.5){ var q=.25+.75*pop((t-B)/.5), px=s.x+d.foot.x*s.k, py=s.y+d.foot.y*s.k; g.save(); g.beginPath(); g.rect(0,0,W,s.y+s.h); g.clip(); g.translate(px,py); g.scale(q,q); g.translate(-px,-py); g.drawImage(d.pet,s.x,s.y,s.w,s.h); g.restore(); }
      g.restore();
    }
    if(d.place&&t>=.75&&t<A){ var u=pop((t-.75)/.5); g.save(); g.translate(W/2,2500+(960-2500)*u); g.rotate(.09*u); g.shadowColor='rgba(0,0,0,.45)'; g.shadowBlur=30; g.shadowOffsetY=12; g.fillStyle='#fff'; g.fillRect(-320,-400,640,800); g.shadowColor='transparent'; photoCard(g,d); g.restore(); }
    if(t>=A&&t<B){ /* the photo becomes a card, flips, and lands where the pet belongs */
      var q2=ease((t-A)/(B-A)), turn=q2*Math.PI*3, c=Math.cos(turn), from=d.place?1:1.55, k=from+(.3-from)*q2, mx=s.x+d.mid.x*s.k, my=s.y+d.mid.y*s.k;
      g.save(); g.translate(W/2+(mx-W/2)*q2,960+(my-960)*q2); g.rotate(.09*(1-q2)); g.scale(Math.max(.02,Math.abs(c))*k,k); g.shadowColor='rgba(0,0,0,.45)'; g.shadowBlur=30; g.shadowOffsetY=12; g.fillStyle='#fff'; g.fillRect(-320,-400,640,800); g.shadowColor='transparent'; if(c>0){ photoCard(g,d); } else { backCard(g); } g.restore();
    }
    if(t>=B&&t<B+.12){ g.globalAlpha=.6*(1-(t-B)/.12); g.fillStyle='#fff'; g.fillRect(0,0,W,H); g.globalAlpha=1; }
    if(t>=B&&t<B+2&&d.party){ var e=t-B, col=['#ffcf4a','#ff7d5c','#7fd1c1','#ffffff']; for(i=0;i<46;i++){ var a=i*2.4, v=520+(i*197%620), x=W/2+Math.cos(a)*v*e*(1.25-e*.3), y=s.y+s.h*.55+Math.sin(a)*v*e*.8-420*e+900*e*e*.62; g.save(); g.globalAlpha=clamp((2-e)*1.6); g.translate(x,y); g.rotate(a+e*7); g.fillStyle=col[i%4]; g.fillRect(-13,-6,26,12); g.restore(); } g.globalAlpha=1; }
    if(t<A+.15){ caption(g,d.before,d.place?96:200); } else if(t>B+.6){ caption(g,d.after,150); }
    g.font='600 34px '+FONT; g.textBaseline='middle'; g.textAlign='center'; var w=g.measureText(d.mark).width; g.fillStyle='rgba(20,20,20,.62)'; g.beginPath(); g.roundRect(W/2-w/2-26,1526,w+52,60,30); g.fill(); g.fillStyle='#fff'; g.fillText(d.mark,W/2,1558);
  }

  function can(){ return typeof VideoEncoder!=='undefined'&&typeof VideoFrame!=='undefined'&&!!(root.CanvasRenderingContext2D&&CanvasRenderingContext2D.prototype.roundRect); }
  async function setup(){
    var list=[['avc1.640028',1],['avc1.4d0028',1],['avc1.42e028',1],['avc1.4d001f',2/3],['avc1.42e01f',2/3]], i;
    for(i=0;i<list.length;i++){
      var c={codec:list[i][0],width:W*list[i][1],height:H*list[i][1],bitrate:list[i][1]===1?7e6:3.5e6,framerate:FPS,avc:{format:'avc'}};
      try{ var r=await VideoEncoder.isConfigSupported(c); if(r&&r.supported){ return c; } }catch(e){}
    }
    return null;
  }
  var lib=null;
  function muxer(){ return lib||(lib=new Promise(function(ok,no){ if(root.Mp4Muxer){ ok(); return; } var s=document.createElement('script'); s.src='engine/mp4-muxer.js?v=1'; s.onload=ok; s.onerror=function(){ lib=null; no(new Error('download')); }; document.head.appendChild(s); })); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }
  async function encode(d,cfg,progress){
    var M=root.Mp4Muxer, target=new M.ArrayBufferTarget(), mux=new M.Muxer({target:target,video:{codec:'avc',width:cfg.width,height:cfg.height,frameRate:FPS},fastStart:'in-memory'}), bad=null;
    var enc=new VideoEncoder({output:function(c,m){ mux.addVideoChunk(c,m); },error:function(e){ bad=e; }}); enc.configure(cfg);
    var c=document.createElement('canvas'); c.width=cfg.width; c.height=cfg.height; var g=c.getContext('2d',{alpha:false}), k=cfg.width/W, n=Math.round(END*FPS), i;
    try{
      for(i=0;i<n;i++){
        g.setTransform(k,0,0,k,0,0); frame(g,i/FPS,d);
        var f=new VideoFrame(c,{timestamp:Math.round(i*1e6/FPS),duration:Math.round(1e6/FPS)}); enc.encode(f,{keyFrame:i%FPS===0}); f.close();
        var idle=0; while(enc.encodeQueueSize>3&&!bad){ await wait(4); if(++idle>4000){ throw new Error('stuck'); } }
        if(bad){ throw bad; } if(i%6===0){ progress&&progress(Math.round(i/n*100)); await wait(0); }
      }
      await enc.flush(); if(bad){ throw bad; } mux.finalize();
    } finally { try{ enc.close(); }catch(e){} c.width=c.height=1; }
    return new Blob([target.buffer],{type:'video/mp4'});
  }
  async function make(d,progress){
    var cfg=await setup(); if(!cfg){ throw new Error('unsupported'); } await muxer();
    try{ return await encode(d,cfg,progress); }
    catch(e){ if(cfg.width<W){ throw e; } /* some phones say yes to full size and then can't */
      var s={codec:'avc1.42e01f',width:720,height:1280,bitrate:3.5e6,framerate:FPS,avc:{format:'avc'}}; return encode(d,s,progress); }
  }
  root.PetVideo={frame:frame,make:make,can:can,setup:setup,W:W,H:H,FPS:FPS,END:END};
})(typeof window!=='undefined'?window:globalThis);
