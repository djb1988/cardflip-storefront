/* The before-and-after video: the visitor's own photo flips into the finished picture. Made on the visitor's device, so it costs nothing and nothing is uploaded. */
(function(root){
  'use strict';
  var W=1080, H=1920, FPS=30, A=1.7, B=2.5, END=7, FONT='"Inter Tight",Inter,Arial,sans-serif';
  function clamp(x){ return x<0?0:x>1?1:x; }
  function ease(x){ x=clamp(x); return x*x*(3-2*x); }
  function pop(x){ x=clamp(x); return 1-Math.exp(-6*x)*Math.cos(9*x)*(1-x); }
  /* A tiny copy stretched back up makes a soft backdrop on every browser. */
  function soft(im){ var c=document.createElement('canvas'), d=document.createElement('canvas'); c.width=9; c.height=16; d.width=54; d.height=96; var a=c.getContext('2d'), b=d.getContext('2d'), k=Math.max(9/im.width,16/im.height); a.imageSmoothingQuality=b.imageSmoothingQuality='high'; a.drawImage(im,(9-im.width*k)/2,(16-im.height*k)/2,im.width*k,im.height*k); b.drawImage(c,0,0,54,96); b.fillStyle='rgba(8,8,10,.55)'; b.fillRect(0,0,54,96); return d; }
  function box(im){ var k=Math.min(W/im.width,1440/im.height); return {w:im.width*k,h:im.height*k}; }
  function card(g,im,z){ var s=box(im); g.save(); g.scale(z,z); g.beginPath(); g.roundRect(-s.w/2,-s.h/2,s.w,s.h,s.w<W-2?28:0); g.clip(); g.drawImage(im,-s.w/2,-s.h/2,s.w,s.h); g.restore(); }
  function caption(g,t,y,u){ if(!t||u<=0){ return; } g.save(); g.textAlign='center'; g.textBaseline='middle'; var px=84; do{ g.font='800 '+px+'px '+FONT; px-=2; }while(g.measureText(t).width>880&&px>36); var w=g.measureText(t).width+72, h=px*1.5, q=.7+.3*pop(u); g.globalAlpha=clamp(u*5); g.translate(W/2,y); g.scale(q,q); g.fillStyle='#fff'; g.beginPath(); g.roundRect(-w/2,-h/2,w,h,26); g.fill(); g.fillStyle='#0b0b0d'; g.fillText(t,0,px*.05); g.restore(); }
  function frame(g,t,d){
    d.softA=d.softA||soft(d.src||d.pic); d.softB=d.softB||soft(d.pic); g.globalAlpha=1; g.imageSmoothingQuality='high';
    g.drawImage(t<(A+B)/2?d.softA:d.softB,0,0,W,H); g.save(); g.translate(W/2,H/2);
    if(t<A){ card(g,d.src||d.pic,1+.04*t/A); }
    else if(t<B){ var q=ease((t-A)/(B-A)), c=Math.cos(q*Math.PI); g.scale(Math.max(.02,Math.abs(c)),1); card(g,c>0?(d.src||d.pic):d.pic,1-.12*Math.sin(q*Math.PI)); }
    else { card(g,d.pic,1+.06*ease((t-B)/(END-B))); }
    g.restore();
    if(t>=B&&t<B+.14){ g.globalAlpha=.55*(1-(t-B)/.14); g.fillStyle='#fff'; g.fillRect(0,0,W,H); g.globalAlpha=1; }
    if(t<A){ caption(g,d.before,250,(t-.15)/.4); } else if(t>B+.5){ caption(g,d.after,250,(t-B-.5)/.4); }
    if(d.mark){ g.font='700 40px '+FONT; g.textAlign='center'; g.textBaseline='middle'; var w=g.measureText(d.mark).width; g.fillStyle='rgba(8,8,10,.7)'; g.beginPath(); g.roundRect(W/2-w/2-30,1560,w+60,72,36); g.fill(); g.fillStyle='#fff'; g.fillText(d.mark,W/2,1598); }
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
  function muxer(){ return lib||(lib=new Promise(function(ok,no){ if(root.Mp4Muxer){ ok(); return; } var s=document.createElement('script'); s.src='/add-pet-to-photo/engine/mp4-muxer.js?v=1'; s.onload=ok; s.onerror=function(){ lib=null; no(new Error('download')); }; document.head.appendChild(s); })); }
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
