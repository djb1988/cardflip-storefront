(function(){
  'use strict';
  function $(id){ return document.getElementById(id); }
  function track(n,p){ if(window.gtag){ gtag('event',n,p||{}); } }
  var cv=$('cv'), g=cv.getContext('2d'), FONT='"Inter Tight",Inter,Arial,sans-serif';
  var pet=null, isSample=true, scene='resolutions', own=null, flip=false, size=1, pos=null, erasing=false, erased=[], pick=0, job=0;

  /* ---------- the cutout, in a worker on this device ---------- */
  var worker=null, waiting={}, n=0, loaded=0, isReady=false;
  function engine(){
    if(worker){ return worker; }
    worker=new Worker('engine/worker.js?v=4');
    worker.onmessage=function(e){
      if(e.data.progress!=null){ loaded=e.data.progress; tick(); return; } if(e.data.ready){ isReady=true; tick(); return; }
      var w=waiting[e.data.id]; if(!w){ return; } delete waiting[e.data.id]; if(e.data.error){ w[1](new Error(e.data.error)); } else { w[0](e.data); } };
    worker.onerror=function(){ var all=waiting; waiting={}; worker=null; isReady=false; Object.keys(all).forEach(function(k){ all[k][1](new Error('worker')); }); };
    return worker;
  }
  /* What the visitor sees while the parts download: a moving bar, never a dead button. */
  function tick(){ if(!cutting){ return; } var t=isReady?'Cutting out your pet…':loaded>=100?'Almost ready…':'Getting the cutout tool ready… '+loaded+'%'; $('busyText').textContent=t; $('bar').hidden=isReady||loaded>=100; $('bar').firstElementChild.style.width=loaded+'%'; }
  var cutting=false;
  function warm(){ try{ engine().postMessage({}); }catch(e){} }
  function canvas(w,h){ var c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w)); c.height=Math.max(1,Math.round(h)); return c; }
  function loadImage(src){ return new Promise(function(ok,no){ var i=new Image(); i.onload=function(){ ok(i); }; i.onerror=no; i.src=src; }); }
  async function fileToCanvas(file,max){
    var url=URL.createObjectURL(file);
    try{ return toCanvas(await loadImage(url),max); } finally { URL.revokeObjectURL(url); }
  }
  function toCanvas(img,max){
    var w=img.naturalWidth||img.width, h=img.naturalHeight||img.height, k=Math.min(1,max/Math.max(w,h)), c=canvas(w*k,h*k), x=c.getContext('2d');
    x.imageSmoothingQuality='high'; x.drawImage(img,0,0,c.width,c.height); return c;
  }
  /* Keep the biggest shape (and anything nearly as big), drop haze and specks. */
  function clean(m){
    var S=320, N=S*S, lab=new Int32Array(N), sizes=[0], q=new Int32Array(N), i, id=0;
    for(i=0;i<N;i++){
      if(m[i]<.5||lab[i]){ continue; }
      id++; var a=0,b=0; q[b++]=i; lab[i]=id;
      while(a<b){ var p=q[a++], px=p%S; [px?p-1:-1, px<S-1?p+1:-1, p-S, p+S].forEach(function(t){ if(t>=0&&t<N&&!lab[t]&&m[t]>=.5){ lab[t]=id; q[b++]=t; } }); }
      sizes.push(b);
    }
    var big=Math.max.apply(null,sizes); if(big<N*.01){ return null; }
    var keep=new Uint8Array(N), R=4;
    for(i=0;i<N;i++){ if(lab[i]&&sizes[lab[i]]>=big*.3){ var y=i/S|0, x=i%S; for(var dy=-R;dy<=R;dy++){ for(var dx=-R;dx<=R;dx++){ var yy=y+dy, xx=x+dx; if(yy>=0&&yy<S&&xx>=0&&xx<S){ keep[yy*S+xx]=1; } } } } }
    for(i=0;i<N;i++){ var v=keep[i]?(m[i]-.2)/.6:0; v=v<0?0:v>1?1:v; m[i]=v*v*(3-2*v); }
    return m;
  }
  async function cut(src){
    var s=canvas(320,320), sx=s.getContext('2d',{willReadFrequently:true}); sx.imageSmoothingQuality='high'; sx.fillStyle='#fff'; sx.fillRect(0,0,320,320); sx.drawImage(src,0,0,320,320);
    var px=sx.getImageData(0,0,320,320).data, id=++n;
    var r=await new Promise(function(ok,no){ waiting[id]=[ok,no]; engine().postMessage({id:id,px:px}); });
    var m=clean(r.mask); if(!m){ return null; }
    var mc=canvas(320,320), mx=mc.getContext('2d'), d=mx.createImageData(320,320), i, x0=320,y0=320,x1=0,y1=0;
    for(i=0;i<m.length;i++){ d.data[i*4+3]=m[i]*255; if(m[i]>.15){ var x=i%320,y=i/320|0; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } }
    mx.putImageData(d,0,0);
    var full=canvas(src.width,src.height), f=full.getContext('2d'); f.imageSmoothingQuality='high';
    f.drawImage(mc,0,0,full.width,full.height); f.globalCompositeOperation='source-in'; f.drawImage(src,0,0);
    var kx=src.width/320, ky=src.height/320, out=canvas((x1-x0+1)*kx,(y1-y0+1)*ky);
    out.getContext('2d').drawImage(full,-x0*kx,-y0*ky);
    return {c:out, at:{x:x0*kx+(src.offX||0),y:y0*ky+(src.offY||0),w:(x1-x0+1)*kx,h:(y1-y0+1)*ky}, grounded:y1<317, sideCut:x0<2||x1>317};
  }

  /* ---------- finishing touches ---------- */
  function mean(c,x,y,w,h){
    var t=canvas(24,24), q=t.getContext('2d',{willReadFrequently:true}); q.drawImage(c,x,y,w,h,0,0,24,24);
    var d=q.getImageData(0,0,24,24).data, r=[0,0,0], a=0; for(var i=0;i<d.length;i+=4){ var k=d[i+3]/255; a+=k; r[0]+=d[i]*k; r[1]+=d[i+1]*k; r[2]+=d[i+2]*k; }
    return a?r.map(function(v){ return v/a; }):[128,128,128];
  }
  /* Nudge the pet's brightness and color toward the photo's, so it sits in better. */
  function match(){
    if(!pet){ return; }
    if(scene!=='own'||!own){ pet.show=pet.c; return; }
    var a=mean(pet.c,0,0,pet.c.width,pet.c.height), b=mean(own,0,0,own.width,own.height), k=[0,1,2].map(function(i){ var v=1+.32*(b[i]/Math.max(20,a[i])-1); return Math.min(1.25,Math.max(.72,v)); });
    var c=canvas(pet.c.width,pet.c.height), x=c.getContext('2d'); x.drawImage(pet.c,0,0);
    var d=x.getImageData(0,0,c.width,c.height), p=d.data; for(var i=0;i<p.length;i+=4){ p[i]*=k[0]; p[i+1]*=k[1]; p[i+2]*=k[2]; } x.putImageData(d,0,0); pet.show=c;
  }
  function outline(){
    if(!pet){ return; }
    var c=pet.c, w=canvas(c.width,c.height), x=w.getContext('2d'); x.drawImage(c,0,0); x.globalCompositeOperation='source-in'; x.fillStyle='#fff'; x.fillRect(0,0,w.width,w.height); pet.white=w;
  }

  /* ---------- the four cards ---------- */
  var LINES={
    resolutions:[['Nap in more places','Act like I was never fed','Answer to my name. Sometimes.'],['Forgive the vacuum','Supervise every meal','Take up more of the bed'],['Bark at fewer leaves. Maybe.','Never miss a snack','Be told I’m good, daily'],['Stare until it works','Sit on the clean laundry','Greet everyone like a celebrity']],
    employee:[['For outstanding work in','watching the front door'],['For never once missing','a dropped piece of cheese'],['For leading every meeting','from somebody’s lap'],['For excellence in','napping under pressure']],
    cover:[['The snack issue','“I’ve eaten twice. They don’t know.”','10 spots to nap before noon'],['The couch issue','Whose side is it? Mine.','How to look innocent in one second'],['The big walk issue','That squirrel: the full story','Sticks we loved this year']],
    wanted:[['For stealing one (1) sock','and showing no regret'],['For eating the sandwich','while looking right at us'],['For taking the whole bed','night after night'],['For stealing hearts','in broad daylight']]
  };
  /* A link such as ?r=3,10,25 opens the card with those three resolutions. */
  var IDEAS=window.PET_IDEAS||[], Q=new URLSearchParams(location.search), chosen=(Q.get('r')||'').split(',').filter(function(v,i,a){ return /^\d{1,3}$/.test(v)&&IDEAS[+v]&&a.indexOf(v)===i; }).slice(0,3).map(function(v){ return IDEAS[+v][1]; });
  if(chosen.length){ LINES.resolutions.unshift(chosen); }
  function newLines(){
    if(scene!=='resolutions'||IDEAS.length<9||pick<LINES.resolutions.length-1){ pick++; return; }
    var kind=Math.random()<.6?'d':'c', from=IDEAS.filter(function(i){ return i[0]==='a'||i[0]===kind; }), out=[]; while(out.length<3){ var t=from.splice(Math.random()*from.length|0,1)[0][1]; out.push(t); }
    LINES.resolutions.push(out); pick=LINES.resolutions.length-1;
  }
  function line(k){ return LINES[k][pick%LINES[k].length]; }
  function petName(){ return ($('name').value.trim()||$('name').placeholder); }
  function fit(t,max,weight,px,fam){ do{ g.font=weight+' '+px+'px '+(fam||FONT); if(g.measureText(t).width<=max){ break; } px-=2; }while(px>16); return px; }
  function text(t,x,y,max,weight,px,color,align,fam){ px=fit(t,max,weight,px,fam); g.fillStyle=color; g.textAlign=align||'center'; g.textBaseline='alphabetic'; g.fillText(t,x,y); return px; }
  function wrap(t,max,weight,px){ g.font=weight+' '+px+'px '+FONT; var out=[],cur=''; t.split(' ').forEach(function(w){ var u=cur?cur+' '+w:w; if(g.measureText(u).width>max&&cur){ out.push(cur); cur=w; } else { cur=u; } }); out.push(cur); return out; }
  var W=1080,H=1350, SERIF='Georgia,"Times New Roman",serif';
  var CARDS={
    resolutions:{at:[.70,.965,.60], back:function(){
      g.fillStyle='#17325c'; g.fillRect(0,0,W,H);
      var c=['#ffcf4a','#ff7d5c','#7fd1c1','#ffffff'], r=7; for(var i=0;i<90;i++){ r=(r*9301+49297)%233280; var x=r/233280*W; r=(r*9301+49297)%233280; var y=r/233280*H; g.fillStyle=c[i%4]; g.globalAlpha=.75; g.save(); g.translate(x,y); g.rotate(i); g.fillRect(-9,-4,18,8); g.restore(); } g.globalAlpha=1;
      g.fillStyle='#fffaf0'; g.beginPath(); g.roundRect(60,60,W-120,560,28); g.fill();
      text(petName()+'’s 2027 resolutions',W/2,158,W-200,800,68,'#17325c');
      var y=250; line('resolutions').forEach(function(t,i){ g.fillStyle='#d9481f'; g.beginPath(); g.arc(142,y-14,30,0,7); g.fill(); text(String(i+1),142,y,50,800,38,'#fff'); wrap(t,W-340,600,46).forEach(function(s){ text(s,200,y+2,W-300,600,46,'#202124','left'); y+=56; }); y+=52; });
    }},
    employee:{at:[.5,.775,.50], back:function(){
      g.fillStyle='#efe6d6'; g.fillRect(0,0,W,H); g.strokeStyle='#a9803a'; g.lineWidth=22; g.strokeRect(38,38,W-76,H-76); g.lineWidth=4; g.strokeRect(68,68,W-136,H-136);
      text('EMPLOYEE',W/2,205,W-240,900,128,'#1d3b36'); text('OF THE MONTH',W/2,285,W-240,700,62,'#a9803a');
      g.fillStyle='#8fb8b0'; g.fillRect(190,330,W-380,H*.775-330); g.strokeStyle='#fff'; g.lineWidth=14; g.strokeRect(190,330,W-380,H*.775-330);
    }, front:function(){
      g.fillStyle='#1d3b36'; g.beginPath(); g.roundRect(230,H*.775-12,W-460,112,14); g.fill(); text(petName(),W/2,H*.775+68,W-520,800,74,'#fff');
      var l=line('employee'); text(l[0],W/2,1204,W-240,500,42,'#1d3b36'); text(l[1],W/2,1256,W-240,700,44,'#1d3b36');
    }},
    cover:{at:[.5,.80,.62], back:function(){
      var b=g.createLinearGradient(0,0,0,H*.8); b.addColorStop(0,'#ff8a5c'); b.addColorStop(1,'#f4c95d'); g.fillStyle=b; g.fillRect(0,0,W,H);
      var nm=petName().toUpperCase(), px=fit(nm,W-110,900,300); g.fillStyle='#fff'; g.textAlign='center'; g.fillText(nm,W/2,90+px*.74);
    }, front:function(){
      g.fillStyle='#202124'; g.fillRect(0,H*.8,W,H*.2); var l=line('cover'); text(l[0],64,H*.8+92,W-128,800,76,'#ffcf4a','left'); text(l[1],64,H*.8+150,W-128,600,40,'#fff','left'); text(l[2],64,H*.8+204,W-128,600,40,'#fff','left');
    }},
    /* For rescues: the animal's own photo, cut out and otherwise unchanged. */
    adopt:{at:[.5,.80,.56], back:function(){
      g.fillStyle='#0f4c5c'; g.fillRect(0,0,W,H); g.fillStyle='#ffcf4a'; g.beginPath(); g.arc(W/2,H*.62,430,0,7); g.fill();
      text('My 2027 resolution:',W/2,112,W-160,600,54,'#ffffff'); text('Find my person',W/2,232,W-120,900,124,'#ffffff');
    }, front:function(){
      var nm=$('name').value.trim()||(isSample?'Biscuit':''), about=$('about').value.trim()||(isSample?'Three years old. Excellent napper.':''), how=$('how').value.trim()||'Message us to meet me';
      g.fillStyle='#fffaf0'; g.fillRect(0,H*.8,W,H*.2); text(nm?nm+' is looking for a home':'I’m looking for a home',56,H*.8+82,W-112,800,66,'#0f4c5c','left'); if(about){ text(about,56,H*.8+136,W-112,500,40,'#202124','left'); } text(how,56,H*.8+(about?190:146),W-112,700,42,'#b93a16','left');
    }},
    wanted:{at:[.5,.735,.45], back:function(){
      var b=g.createRadialGradient(W/2,H/2,200,W/2,H/2,900); b.addColorStop(0,'#ecd9ae'); b.addColorStop(1,'#c39f62'); g.fillStyle=b; g.fillRect(0,0,W,H);
      g.strokeStyle='#4a3216'; g.lineWidth=8; g.strokeRect(46,46,W-92,H-92);
      text('WANTED',W/2,240,W-200,700,200,'#3b2710','center',SERIF); g.fillStyle='#d8bf8a'; g.fillRect(170,300,W-340,H*.735-300); g.lineWidth=5; g.strokeRect(170,300,W-340,H*.735-300);
    }, front:function(){
      text(petName(),W/2,1092,W-220,700,96,'#3b2710','center',SERIF); var l=line('wanted'); text(l[0],W/2,1156,W-200,400,46,'#3b2710','center',SERIF); text(l[1],W/2,1208,W-200,400,46,'#3b2710','center',SERIF); text('Reward: treats',W/2,1272,W-300,700,44,'#8a2b13','center',SERIF);
    }}
  };

  /* ---------- drawing ---------- */
  function place(){
    var a=scene==='own'?[.5,pet&&!pet.grounded?1:.96,.5]:CARDS[scene].at; pos={x:a[0],y:(scene!=='own'&&pet&&!pet.grounded&&a[1]>.9)?1:a[1]}; size=1; $('size').value=100; flip=false;
    if(scene!=='own'&&pet){ if(cv.width!==W||cv.height!==H){ cv.width=W; cv.height=H; } var b=box(), over=b.x+b.w-(W-22); if(over>0){ pos.x-=over/W; } }
  }
  function box(){
    var base=(scene==='own'?.42:CARDS[scene].at[2]), h=cv.height*base, w=h*pet.c.width/pet.c.height, max=cv.width*(scene==='own'?.7:scene==='resolutions'?.66:scene==='wanted'||scene==='employee'?.62:.94); if(w>max){ h*=max/w; w=max; }
    w*=size; h*=size; return {x:pos.x*cv.width-w/2, y:pos.y*cv.height-h, w:w, h:h};
  }
  function touched(){ if(film&&!filming){ dropFilm(); } }
  function drawPet(im,b,dx,dy){ g.save(); g.translate(b.x+b.w/2+(dx||0),b.y+(dy||0)); if(flip){ g.scale(-1,1); } g.drawImage(im,-b.w/2,0,b.w,b.h); g.restore(); }
  var part='';  /* for the video: 'empty' is the card without the pet, 'pet' is the pet alone, 'full' is both; none carries the small mark */
  function draw(){
    var isOwn=scene==='own'&&own;
    var w=isOwn?own.width:W, h=isOwn?own.height:H; if(cv.width!==w||cv.height!==h){ cv.width=w; cv.height=h; }
    g.imageSmoothingQuality='high'; g.globalAlpha=1;
    var card=isOwn?null:CARDS[scene];
    if(part!=='pet'){ if(isOwn){ g.drawImage(own,0,0); } else { card.back(); } }
    if(pet&&part!=='empty'){
      var b=box();
      if(isOwn){
        if(pet.grounded){ g.save(); g.translate(b.x+b.w/2,b.y+b.h*.985); g.scale(1,.13); var s=g.createRadialGradient(0,0,0,0,0,b.w*.52); s.addColorStop(0,'rgba(0,0,0,.5)'); s.addColorStop(.6,'rgba(0,0,0,.28)'); s.addColorStop(1,'rgba(0,0,0,0)'); g.fillStyle=s; g.fillRect(-b.w,-b.w,b.w*2,b.w*2); g.restore(); }
        drawPet(pet.show||pet.c,b);
      } else {
        g.save();
        if(scene==='employee'){ g.beginPath(); g.rect(197,0,W-394,H*.775); g.clip(); } if(scene==='wanted'){ g.beginPath(); g.rect(172,0,W-344,H*.735); g.clip(); }
        for(var i=0;i<24;i++){ drawPet(pet.white,b,Math.cos(i*Math.PI/12)*9,Math.sin(i*Math.PI/12)*9); }
        drawPet(pet.c,b); g.restore();
      }
    }
    if(card&&card.front&&part!=='pet'){ card.front(); }
    if(part){ return; } touched();
    var px=Math.max(15,Math.round(Math.min(cv.width,cv.height)*.024)), t=(isSample?'AI-made example':scene==='adopt'?'Cut out from a photo':'AI cutout')+' · made free at getcardflip.com'; g.font='600 '+px+'px '+FONT; var tw=g.measureText(t).width;
    g.fillStyle='rgba(20,20,20,.62)'; g.beginPath(); g.roundRect(cv.width-tw-px*2.2,cv.height-px*2.5,tw+px*1.5,px*1.8,px*.9); g.fill(); g.fillStyle='#fff'; g.textAlign='left'; g.textBaseline='middle'; g.fillText(t,cv.width-tw-px*1.45,cv.height-px*1.57); g.textBaseline='alphabetic';
  }

  /* ---------- the short video ---------- */
  function layer(p){ var c0=cv, g0=g; cv=canvas(c0.width,c0.height); g=cv.getContext('2d'); part=p; try{ draw(); return cv; } finally { cv=c0; g=g0; part=''; } }
  function videoParts(){
    var b=box(), nm=petName(), isOwn=scene==='own'&&own, a=isOwn?mean(own,0,0,own.width,own.height).map(function(v){ return Math.round(v*.45); }):null;
    var says={resolutions:['This is '+nm+'.','New year. Same '+nm+'.'],employee:['This is '+nm+'.','Finally, a job.'],cover:['This is '+nm+'.','Famous now.'],wanted:['This is '+nm+'.|Looks innocent.','Is not.'],adopt:['This is '+nm+'.','Looking for a home.'],own:['Somebody’s missing.','Fixed it.']}[scene];
    if(scene==='adopt'&&!$('name').value.trim()){ says[0]='Hi there.'; }
    return {src:source,at:pet.at,full:layer('full'),empty:layer('empty'),pet:layer('pet'),name:scene==='adopt'?$('name').value.trim():isOwn&&!$('name').value.trim()?'':nm,before:says[0],after:says[1],place:!!isOwn,party:scene==='resolutions'||scene==='cover'||scene==='employee',
      color:isOwn?'rgb('+a.join(',')+')':{resolutions:'#0e2344',employee:'#1d3b36',cover:'#202124',wanted:'#4a3216',adopt:'#0a3540'}[scene],
      foot:{x:b.x+b.w/2,y:Math.min(cv.height,b.y+b.h)},mid:{x:b.x+b.w/2,y:b.y+b.h/2},mark:(scene==='adopt'?'Cut out from a photo':'AI cutout')+' · make yours free: getcardflip.com/try'};
  }
  var film=null, filming=false;
  function dropFilm(){ if(film){ URL.revokeObjectURL(film.url); film=null; } $('clip').hidden=true; $('clipV').removeAttribute('src'); videoButton(); }
  /* Cards only: a quick cutout pasted into a real photo doesn't look good enough to post. */
  function videoButton(){ $('mkVideo').hidden=!canFilm||!pet||isSample||scene==='own'||!!film; }
  var canFilm=false; if(window.PetVideo&&PetVideo.can()){ PetVideo.setup().then(function(c){ canFilm=!!c; dropFilm(); },function(){}); }
  $('mkVideo').addEventListener('click',async function(){
    if(filming||!pet||isSample||!source){ return; } if(scene!=='own'&&scene!=='adopt'&&!$('name').value.trim()){ $('msg').textContent='Type your pet’s name first, so the video has the right one.'; $('name').focus(); return; } filming=true; if(boxing){ setBoxing(false); } if(erasing){ setErase(false); } $('msg').textContent=''; var t0=Date.now(), was=job; track('video_start',{scene:scene});
    busy('Making your video… 0%'); $('bar').hidden=false; $('bar').firstElementChild.style.width='0%'; cv.scrollIntoView({block:'center',behavior:'smooth'});
    try{
      var b=await PetVideo.make(videoParts(),function(p){ $('busyText').textContent='Making your video… '+p+'%'; $('bar').firstElementChild.style.width=p+'%'; });
      if(was!==job){ return; } dropFilm(); film={blob:b,url:URL.createObjectURL(b)}; $('clipV').src=film.url; $('clip').hidden=false; $('mkVideo').hidden=true; $('clipV').play().catch(function(){}); $('clip').scrollIntoView({block:'center',behavior:'smooth'});
      track('video_made',{scene:scene,seconds:Math.round((Date.now()-t0)/1000)});
    }catch(e){ $('msg').textContent='The video didn’t work on this device, sorry. Your picture still does.'; track('video_error',{kind:String(e&&e.message).slice(0,60)}); }
    finally{ filming=false; if(was===job){ busy(''); $('bar').hidden=true; } }
  });
  function filmFile(){ return new File([film.blob],fileName().replace(/jpg$/,'mp4'),{type:'video/mp4'}); }
  try{ if(navigator.canShare&&navigator.canShare({files:[new File(['a'],'a.mp4',{type:'video/mp4'})]})){ $('shareV').hidden=false; } }catch(e){}
  $('shareV').addEventListener('click',async function(){ if(!film){ return; } try{ await navigator.share({files:[filmFile()]}); track('video_share',{scene:scene}); }catch(e){} });
  $('saveV').addEventListener('click',function(){ if(!film){ return; } var a=document.createElement('a'); a.href=film.url; a.download=filmFile().name; document.body.appendChild(a); a.click(); a.remove(); track('video_save',{scene:scene}); });

  /* ---------- controls ---------- */
  function busy(t){ $('busy').hidden=!t; if(t){ $('busyText').textContent=t; } }
  function hint(){ $('hint').textContent=boxing?'Drag a box around your pet.':erasing?'Rub over anything that isn’t your pet.':isSample?'That’s our example dog (AI-made). Now try yours.':'Drag your pet to move them.'; }
  var source=null, boxing=false, drag=null;
  async function setPet(src,box){
    var mine=++job; $('msg').textContent=''; setBoxing(false); if(!box){ source=src; } busy('Cutting out your pet…'); cutting=true; tick();
    try{
      var p=await cut(box||src);
      if(mine!==job){ return; }
      if(!p){ $('msg').textContent='We couldn’t find a pet there. Try a photo with the whole pet in view, or draw a box around them.'; $('choose').hidden=false; track('try_no_pet'); return; }
      pet=p; isSample=false; erased=[]; setErase(false); outline(); match(); place(); draw(); dropFilm(); cv.classList.add('live'); $('choose').hidden=false; track(box?'try_box':'try_pet_photo');
    }catch(e){ if(mine===job){
      var net=e&&e.message==='download'; if(!net){ worker&&worker.terminate(); worker=null; isReady=false; }
      $('msg').textContent=net?'The connection dropped while we were getting ready. Check it, then pick your photo again.':'The cutout didn’t work in this browser. Try another one, or email us the photos and we’ll make it for you.'; track('try_error',{kind:net?'download':'engine'}); } }
    finally{ if(mine===job){ cutting=false; busy(''); hint(); } }
  }
  /* Draw a box around the pet, for photos with people, two pets or a busy room. */
  function setBoxing(on){ boxing=on&&!!source; drag=null; $('choose').textContent=boxing?'Cancel':'Wrong part? Draw a box around your pet'; cv.classList.toggle('erasing',boxing||erasing); if(boxing){ setErase(false); drawSource(); } else { draw(); } hint(); }
  function drawSource(){
    var w=source.width,h=source.height; cv.width=w; cv.height=h; g.drawImage(source,0,0); g.fillStyle='rgba(0,0,0,.42)'; g.fillRect(0,0,w,h);
    if(drag){ var x=Math.min(drag.a.x,drag.b.x),y=Math.min(drag.a.y,drag.b.y),bw=Math.abs(drag.a.x-drag.b.x),bh=Math.abs(drag.a.y-drag.b.y); if(bw>2&&bh>2){ g.drawImage(source,x,y,bw,bh,x,y,bw,bh); g.strokeStyle='#fff'; g.lineWidth=Math.max(3,w*.006); g.strokeRect(x,y,bw,bh); } }
  }
  function useBox(){
    var d=drag; drag=null; if(!d){ return; } var w=source.width,h=source.height, x=Math.max(0,Math.min(d.a.x,d.b.x)),y=Math.max(0,Math.min(d.a.y,d.b.y)), x2=Math.min(w,Math.max(d.a.x,d.b.x)),y2=Math.min(h,Math.max(d.a.y,d.b.y));
    if(x2-x<w*.06||y2-y<h*.06){ drawSource(); return; }
    var c=canvas(x2-x,y2-y); c.getContext('2d').drawImage(source,-x,-y); c.offX=x; c.offY=y; setPet(source,c);
  }
  $('choose').addEventListener('click',function(){ setBoxing(!boxing); if(boxing){ cv.scrollIntoView({block:'center',behavior:'smooth'}); } });
  $('pick').addEventListener('click',warm);
  $('pick').addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); warm(); $('petFile').click(); } });
  async function open(f,max){
    try{ return await fileToCanvas(f,max); }catch(e){}
    var head=''; try{ head=String.fromCharCode.apply(null,new Uint8Array(await f.slice(4,12).arrayBuffer())); }catch(e){}
    $('msg').textContent=/^ftyp(hei|hev|mif|msf)/.test(head)||/\.hei[cf]$/i.test(f.name)?'That photo is in the HEIC format, which this browser can’t open. A screenshot of it works, or open this page on the iPhone that took it.':'We couldn’t open that file. Please pick a JPG or PNG photo.';
    track('try_bad_file'); return null;
  }
  async function petPicked(){ var f=$('petFile').files[0]; if(!f){ return; } $('msg').textContent=''; warm(); busy('Opening your photo…'); var c=await open(f,1400); $('petFile').value=''; if(!c){ busy(''); return; } await setPet(c); }
  $('petFile').addEventListener('change',petPicked);
  function choose(s){ scene=s; if(boxing){ boxing=false; setBoxing(false); } document.querySelectorAll('[data-scene]').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.scene===s)); }); $('nameBox').hidden=s==='own'; $('lines').hidden=s==='own'||s==='adopt'; $('adoptBox').hidden=s!=='adopt'; $('real').hidden=s==='adopt'; $('nameLab').textContent=s==='adopt'?'Their name':'Your pet’s name'; $('realHead').textContent=s==='own'?'Want it to look like they were really there?':'Now see them in a real photo of yours'; match(); if(pet){ place(); } draw(); videoButton(); }
  document.querySelectorAll('[data-scene]').forEach(function(b){ b.addEventListener('click',function(){ if(b.dataset.scene==='own'){ $('sceneFile').click(); return; } track('try_scene',{scene:b.dataset.scene}); choose(b.dataset.scene); }); });
  $('sceneFile').addEventListener('change',async function(){ var f=this.files[0]; this.value=''; if(!f){ return; } $('msg').textContent=''; var c=await open(f,1600); if(!c){ return; } own=c; track('try_scene',{scene:'own'}); choose('own'); });
  ['name','about','how'].forEach(function(i){ $(i).addEventListener('input',draw); });
  $('size').addEventListener('input',function(){ size=this.value/100; draw(); });
  $('flip').addEventListener('click',function(){ flip=!flip; draw(); });
  $('lines').addEventListener('click',function(){ newLines(); draw(); });
  function setErase(on){ erasing=on; $('erase').setAttribute('aria-pressed',String(on)); $('erase').textContent=on?'Done erasing':'Erase leftovers'; $('undo').hidden=!erased.length; cv.classList.toggle('erasing',on||boxing); hint(); }
  $('erase').addEventListener('click',function(){ if(pet){ if(boxing){ setBoxing(false); } setErase(!erasing); } });
  $('undo').addEventListener('click',function(){ var c=erased.pop(); if(c){ pet.c=c; outline(); match(); draw(); } $('undo').hidden=!erased.length; });

  var pts={}, start=null, last=null;
  function at(e){ var r=cv.getBoundingClientRect(); return {x:(e.clientX-r.left)/r.width*cv.width, y:(e.clientY-r.top)/r.height*cv.height}; }
  function rub(p,q){ var b=box(), k=pet.c.width/b.w, c=pet.c.getContext('2d'); function m(o){ var x=(o.x-b.x)*k; return [flip?pet.c.width-x:x,(o.y-b.y)*k]; } var a=m(p), z=m(q); c.save(); c.globalCompositeOperation='destination-out'; c.lineCap='round'; c.lineWidth=cv.width*.05*k; c.beginPath(); c.moveTo(a[0],a[1]); c.lineTo(z[0]+.01,z[1]); c.stroke(); c.restore(); if(pet.show&&pet.show!==pet.c){ var o=pet.show.getContext('2d'); o.save(); o.globalCompositeOperation='destination-in'; o.drawImage(pet.c,0,0); o.restore(); } }
  cv.addEventListener('pointerdown',function(e){ if(boxing){ cv.setPointerCapture(e.pointerId); var o=at(e); drag={a:o,b:o}; return; } if(!pet){ return; } cv.setPointerCapture(e.pointerId); pts[e.pointerId]=last=at(e);
    if(erasing){ var c=canvas(pet.c.width,pet.c.height); c.getContext('2d').drawImage(pet.c,0,0); erased.push(c); if(erased.length>4){ erased.shift(); } rub(last,last); draw(); return; }
    var ids=Object.keys(pts); start={p:at(e),x:pos.x,y:pos.y,size:size,d:ids.length===2?Math.hypot(pts[ids[0]].x-pts[ids[1]].x,pts[ids[0]].y-pts[ids[1]].y):0}; });
  cv.addEventListener('pointermove',function(e){ if(boxing){ if(drag){ drag.b=at(e); drawSource(); } return; } if(!pts[e.pointerId]||!pet){ return; } var p=at(e); pts[e.pointerId]=p;
    if(erasing){ rub(last,p); last=p; draw(); return; } if(!start){ return; }
    var ids=Object.keys(pts);
    if(ids.length>1){ var d=Math.hypot(pts[ids[0]].x-pts[ids[1]].x,pts[ids[0]].y-pts[ids[1]].y); if(start.d){ size=Math.min(1.8,Math.max(.2,start.size*d/start.d)); $('size').value=size*100; } }
    else { pos.x=Math.min(1.1,Math.max(-.1,start.x+(p.x-start.p.x)/cv.width)); pos.y=Math.min(1.35,Math.max(.1,start.y+(p.y-start.p.y)/cv.height)); }
    draw(); });
  function up(e){ if(boxing){ useBox(); return; } if(!pts[e.pointerId]){ return; } delete pts[e.pointerId]; start=null; if(erasing&&pet){ outline(); draw(); $('undo').hidden=!erased.length; } }
  cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',up);

  function blob(){ return new Promise(function(ok){ cv.toBlob(ok,'image/jpeg',.92); }); }
  function fileName(){ return (petName().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'my-pet')+'-cardflip.jpg'; }
  $('save').addEventListener('click',async function(){ var u=URL.createObjectURL(await blob()), a=document.createElement('a'); a.href=u; a.download=fileName(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); },4000); track('try_save',{scene:scene,sample:isSample}); });
  try{ if(navigator.canShare&&navigator.canShare({files:[new File([''],'a.jpg',{type:'image/jpeg'})]})){ $('share').hidden=false; } }catch(e){}
  $('share').addEventListener('click',async function(){ var f=new File([await blob()],fileName(),{type:'image/jpeg'}); try{ await navigator.share({files:[f],text:scene==='adopt'?'':scene==='resolutions'?'My pet’s 2027 resolutions. Make yours free: getcardflip.com/try':'Made free at getcardflip.com/try'}); track('try_share',{scene:scene,sample:isSample}); }catch(e){} });
  $('toPreview').addEventListener('click',function(){ track('try_to_preview',{scene:scene,sample:isSample}); });

  /* ?video=test picks our demo cat, to check the video on a new device. */
  if(Q.get('video')==='test'){ loadImage('/hero-cat.webp').then(function(i){ $('name').value='Olive'; choose('wanted'); return setPet(toCanvas(i,1400)); }); }

  /* Fetch the cutout engine early, so it's ready by the time a photo is picked. */
  window.addEventListener('load',function(){ if(!(navigator.connection&&navigator.connection.saveData)){ setTimeout(warm,800); } });

  /* ---------- start with the example ---------- */
  if(Q.get('card')==='adopt'){ choose('adopt'); track('try_open',{card:'adopt'}); } else { draw(); if(chosen.length){ track('try_open',{card:'ideas'}); } }
  if($('petFile').files.length){ petPicked(); }
  if(document.fonts&&document.fonts.load){ Promise.all(['900','800','700','600','500'].map(function(w){ return document.fonts.load(w+' 40px "Inter Tight"'); })).then(draw,function(){}); }
  loadImage('sample-cut.webp').then(function(i){ if(pet||job){ return; } var c=toCanvas(i,1200); pet={c:c,grounded:true}; outline(); match(); place(); draw(); cv.classList.add('live'); hint(); },function(){});
})();
