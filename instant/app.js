/* Instant pictures: talks to our own small server (window.CF_API). ?demo=1 runs it with ready-made examples and no server. */
(async function(){
  'use strict';
  var $=function(i){ return document.getElementById(i); }, NAMES={booked:'Booked',boss:'The boss',getaway:'Getaway driver',spa:'Spa day',gym:'Leg day',sushi:'Sushi chef',earth:'Earth, meet paw',surf:'Big wave',salon:'Salon day',stadium:'If it fits',long:'The long walk',space:'Fetch, in orbit'};
  var Q=new URLSearchParams(location.search), demo=Q.get('demo')==='1', scene='booked', last=null, me=null, busy=false, timer=0, urls=[];
  function mem(k,v){ try{ if(v===undefined){ return localStorage.getItem(k); } if(v===null){ localStorage.removeItem(k); } else { localStorage.setItem(k,v); } }catch(e){} return null; }
  var visitor=mem('cf_visitor'); if(!/^[a-f0-9]{32}$/.test(visitor||'')){ visitor=Array.from(crypto.getRandomValues(new Uint8Array(16)),function(x){ return x.toString(16).padStart(2,'0'); }).join(''); mem('cf_visitor',visitor); }
  // Lets us test before opening. The server knows only a scrambled copy of this key.
  var K=/^#tester=([a-f0-9]{64})$/.exec(location.hash); if(K){ mem('cf_tester',K[1]); history.replaceState(null,'',location.pathname+location.search); }
  function track(n,p){ if(window.gtag&&!demo){ gtag('event',n,p||{}); } }
  async function api(method,path,body){
    if(demo){ return window.CF_DEMO(method,path,body); }
    var h={'x-visitor':visitor}, t=mem('cf_session'), k=mem('cf_tester'); if(k){ h['x-tester']=k; } if(t){ h.authorization='Bearer '+t; } if(body&&!(body instanceof FormData)){ h['content-type']='application/json'; body=JSON.stringify(body); }
    var r; try{ r=await fetch(window.CF_API+'/api/'+path,{method:method,headers:h,body:body}); }catch(e){ throw new Error('We couldn’t reach our server. Check your connection and try again.'); }
    if((r.headers.get('content-type')||'').indexOf('json')<0&&r.ok){ return r.blob(); }
    var j=await r.json().catch(function(){ return {}; }); if(!r.ok){ var x=new Error(j.message||'Something went wrong. Please try again.'); x.code=j.code; throw x; } return j;
  }
  async function show(img,id,full){ var b=await api('GET','pic/'+id+(full?'/full':'')), u=URL.createObjectURL(b); urls.push(u); img.src=u; return b; }
  // The browsers inside TikTok, Instagram and similar apps often refuse downloads, so there the picture opens to press and hold.
  var INAPP=/tiktok|musical_ly|bytedance|bytelocale|instagram|fban|fbav|snapchat|pinterest/i.test(navigator.userAgent)||Q.get('inapp')==='1';
  function hold(b){ var d=document.createElement('dialog'), h=document.createElement('h2'), i=new Image(), t=document.createElement('p'), x=document.createElement('button'), r=new FileReader(); h.textContent='Save your picture'; i.alt='Your finished picture'; i.style.cssText='display:block;max-width:100%;max-height:56vh;margin:12px auto;border-radius:14px;'; t.className='hint'; t.textContent='Press and hold the picture, then choose Save. If this app won’t let you, open getcardflip.com in Safari or Chrome. The private link we emailed you when you paid works there too.'; x.className='btn btn-primary'; x.style.cssText='width:100%;margin-top:14px;'; x.textContent='Done'; x.onclick=function(){ d.close(); }; d.onclose=function(){ d.remove(); }; r.onload=function(){ i.src=r.result; }; r.readAsDataURL(b); d.append(h,i,t,x); document.body.append(d); d.showModal(); }
  function save(b,name){ if(INAPP&&b.type.indexOf('image/')===0){ return hold(b); } var a=document.createElement('a'), u=URL.createObjectURL(b); a.href=u; a.download='cardflip-'+(name||'pet').toLowerCase().replace(/[^a-z0-9]+/g,'-')+(b.type==='video/mp4'?'.mp4':b.type==='image/jpeg'?'.jpg':'.png'); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); },6e4); }

  // The before-and-after video. A small copy of the photo stays in this browser, so the video can still be made after paying.
  var JOKE={booked:'Not guilty.',boss:'We need to talk.',getaway:'Get in.',spa:'Do not disturb.',gym:'Never skip leg day.',sushi:'There were four.',earth:'Oops.',surf:'Too easy.',salon:'So I said to her...',stadium:'It fits.',long:'Almost all here.',space:'Fetch!'};
  function kept(){ try{ return JSON.parse(mem('cf_photos')||'[]'); }catch(e){ return []; } }
  function forget(id){ mem('cf_photos',id?JSON.stringify(kept().filter(function(x){ return x.id!==id; })):null); }
  async function keep(id,blob){ var b=await createImageBitmap(blob), k=Math.min(1,1080/Math.max(b.width,b.height)), c=document.createElement('canvas'); c.width=Math.round(b.width*k); c.height=Math.round(b.height*k); c.getContext('2d').drawImage(b,0,0,c.width,c.height); mem('cf_photos',JSON.stringify([{id:id,p:c.toDataURL('image/jpeg',.82)}].concat(kept()).slice(0,6))); }
  async function film(p,btn,out){ if(btn.disabled){ return; } var t=btn.textContent; btn.disabled=true; out.textContent=''; try{
      if(!window.PetVideo){ await new Promise(function(ok,no){ var s=document.createElement('script'); s.src='/instant/video.js?v=1'; s.onload=ok; s.onerror=function(){ no(new Error('We couldn’t load the video maker. Check your connection and try again.')); }; document.head.append(s); }); }
      if(!PetVideo.can()||!(await PetVideo.setup())){ throw new Error('This browser can’t make the video. Please try an up-to-date Chrome, Edge or Safari.'); }
      btn.textContent='Making your video'; if(document.fonts){ await document.fonts.ready; }
      var k=kept().find(function(x){ return x.id===p.id; }), src=k?await createImageBitmap(await (await fetch(k.p)).blob()):null, pic=await createImageBitmap(await api('GET','pic/'+p.id+(p.paid?'/full':'')));
      var v=await PetVideo.make({src:src,pic:pic,before:src?(p.pet?'This is '+p.pet+'.':'One normal photo.'):'',after:JOKE[p.scene]||'',mark:p.paid?'':'getcardflip.com'},function(n){ btn.textContent='Making your video, '+n+'%'; });
      track('instant_video',{scene:p.scene,paid:!!p.paid}); await play(v,p);
    }catch(x){ out.textContent=/^(This|We)/.test(x.message)?x.message:'The video didn’t work this time. Please try again.'; } btn.disabled=false; btn.textContent=t; }
  function play(v,p){ var u=URL.createObjectURL(v), name=(p.pet||'pet')+'-video'; $('vid').src=u; $('vidMsg').textContent=''; $('vidGet').onclick=function(){ if(INAPP&&!$('vidShare').hidden){ return $('vidShare').onclick(); } if(INAPP){ $('vidMsg').textContent='This app’s browser can’t save videos. Log in here, then open getcardflip.com in Safari or Chrome and log in there to make it again.'; return; } save(v,name); };
    var f=null; try{ f=new File([v],'cardflip-'+(p.pet||'pet').toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.mp4',{type:'video/mp4'}); }catch(e){} $('vidShare').hidden=!(f&&navigator.canShare&&navigator.canShare({files:[f]})); $('vidShare').onclick=function(){ navigator.share({files:[f]}).catch(function(){}); };
    $('vidNote').textContent=p.paid?'No watermark. It’s yours.':'Free, with the watermark. Get the picture and the video comes without it.'; $('vdlg').onclose=function(){ $('vid').pause(); $('vid').removeAttribute('src'); URL.revokeObjectURL(u); }; $('vdlg').showModal(); $('vid').play().catch(function(){}); }

  Object.keys(NAMES).forEach(function(k){ var b=document.createElement('button'), i=new Image(); b.type='button'; b.className='th'; b.dataset.s=k; i.src='/scenes/'+k+'.webp'; i.alt=''; b.append(i,NAMES[k]); b.onclick=function(){ pick(k); track('scene_pick',{scene:k}); }; $('strip').append(b); });
  function pick(k){ scene=k; document.querySelectorAll('.th').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.s===k)); }); if(!last){ $('big').src='/scenes/'+k+'.webp'; $('big').alt='AI-made example: '+NAMES[k]; } }
  pick(NAMES[Q.get('scene')]?Q.get('scene'):'booked');

  $('photo').onchange=function(){ var f=$('photo').files[0], d=$('drop'), o=d.querySelector('img'); $('msg').textContent=''; if(o){ o.remove(); } d.querySelector('.ic').hidden=!!f; $('dropHead').textContent=f?'Looking good':'Add a photo'; $('dropText').textContent=f?'Tap to change it':'Pets only, no people in the photo. Face toward the camera, JPG or PNG.'; if(f){ var i=new Image(); i.alt=''; i.onerror=function(){ $('photo').value=''; $('photo').onchange(); $('msg').textContent='This browser can’t open that photo. Please pick a JPG or PNG.'; }; i.src=URL.createObjectURL(f); d.insertBefore(i,d.firstChild); track('photo_added'); } };
  // Redraws the photo smaller. That also drops hidden details such as where it was taken.
  async function small(f){ var b=await createImageBitmap(f), k=Math.min(1,1536/Math.max(b.width,b.height)), c=document.createElement('canvas'); c.width=Math.round(b.width*k); c.height=Math.round(b.height*k); var x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(b,0,0,c.width,c.height); return new Promise(function(r){ c.toBlob(r,'image/jpeg',.9); }); }
  function working(on){ busy=on; $('go').disabled=on; $('stage').classList.toggle('busy',on); $('wait').hidden=!on; clearInterval(timer); if(on){ var p=4; $('bar').style.width='4%'; timer=setInterval(function(){ p+=(94-p)*.045; $('bar').style.width=p+'%'; $('waitText').textContent=p<30?'Looking at your photo':p<72?'Making your picture':'Checking it against your photo'; },1000); } }
  $('form').onsubmit=async function(e){
    e.preventDefault(); if(busy){ return; } $('msg').textContent=''; var f=$('photo').files[0]; if(!f){ $('msg').textContent='Add a photo of your pet first.'; return; }
    working(true); $('stage').scrollIntoView({block:'center',behavior:'smooth'}); track('instant_make',{scene:scene});
    try{ var p; try{ p=await small(f); }catch(x){ throw new Error('This browser can’t open that photo. Please pick a JPG or PNG.'); }
      var d=new FormData(); d.append('photo',p,'pet.jpg'); d.append('scene',scene); d.append('pet',$('pet').value); d.append('website',$('website').value); if(Q.get('engine')){ d.append('engine',Q.get('engine')); }
      last=await api('POST','make',d); await keep(last.id,p).catch(function(){}); await show($('big'),last.id); $('big').alt='Your AI-made picture, with a watermark'; $('tag').textContent='AI-made, your preview'; me=await api('GET','me'); result(); track('instant_ready',{scene:scene});
    }catch(x){ last=null; pick(scene); $('msg').textContent=x.message; track('instant_error',{code:x.code||'other'}); $('msg').scrollIntoView({block:'center',behavior:'smooth'}); }
    working(false); };
  function price(el){ el.textContent=me.credits===1?'Use your paid picture':me.credits?'Use one of your '+me.credits+' paid pictures':'Get it without the watermark, '+me.offer.price; }
  function result(){ var n=last.pet||'your pet'; $('form').hidden=true; $('result').hidden=false; $('resHead').textContent='Here’s '+n+'.'; $('resText').textContent=(last.sure?'':'Our check wasn’t sure about this one, so look closely at the face and markings. ')+(me.credits?'You have '+me.credits+' paid '+(me.credits===1?'picture':'pictures')+' left to use.':last.left?'You have '+last.left+' more free '+(last.left===1?'try':'tries')+' today.':'That was your last free try today.')+(last.test?' [test: '+last.test+']':''); price($('buy')); $('buy3').hidden=!me.offer.three||!!me.credits; $('again').hidden=!last.left; $('save').hidden=!!me.email; $('result').focus({preventScroll:true}); $('maker').scrollIntoView({block:'start',behavior:'smooth'}); }
  $('again').onclick=function(){ last=null; $('result').hidden=true; $('form').hidden=false; $('tag').textContent='AI-made example'; pick(scene); };
  $('film').onclick=function(){ film(last,$('film'),$('vmsg')); }; $('vidNo').onclick=function(){ $('vdlg').close(); };
  // More than one picture can be on its way to Stripe, for example in two tabs.
  function paying(){ return (mem('cf_paying')||'').split(',').filter(Boolean); }
  async function buy(id,out,three){ out.textContent=''; try{ if(me.credits){ await api('POST','pic/'+id+'/unlock'); await get(id); await mine(); return; }
      var link=three?me.offer.three:me.offer.link; if(!link){ throw new Error('Payment isn’t open yet. Your picture is saved, so you can come back for it.'); } track('checkout_click',{place:three?'instant three':'instant'}); mem('cf_paying',[id].concat(paying().filter(function(x){ return x!==id; })).slice(0,5).join(',')); if(demo){ await window.CF_DEMO('PAY',id,three); return paid(); }
      location.assign(link+'?client_reference_id='+id+(me.email?'&prefilled_email='+encodeURIComponent(me.email):'')); }catch(x){ out.textContent=x.message; } }
  $('buy').onclick=function(){ buy(last.id,$('vmsg')); }; $('buy3').onclick=function(){ buy(last.id,$('vmsg'),true); };
  async function get(id){ var p=(me.pics||[]).find(function(x){ return x.id===id; }); save(await api('GET','pic/'+id+'/full'),p&&p.pet); }

  // Back from Stripe: wait for the payment to be confirmed, then show the finished picture.
  async function paid(){ var ids=paying(); $('top').textContent='Thank you! Getting your finished picture ready.'; for(var i=0;i<20;i++){ me=await api('GET','me'); var p=me.pics.find(function(x){ return x.paid&&ids.indexOf(x.id)>=0; }); if(p){ mem('cf_paying',ids.filter(function(x){ return x!==p.id; }).join(',')||null); $('top').textContent='Paid. Here is your finished picture, without the watermark.'; await mine(); return; } await new Promise(function(r){ setTimeout(r,2000); }); } $('top').textContent='Your payment hasn’t reached us yet. Some banks take longer. We’ll email you the finished picture as soon as it does. Nothing after an hour? Write to contact@getcardflip.com and we’ll sort it out.'; if(ids[0]){ api('POST','pic/'+ids[0]+'/late').catch(function(){}); } await mine(); }

  async function mine(){ me=await api('GET','me'); nav(); $('maker').hidden=$('facts').hidden=true; document.querySelector('.top').hidden=true; $('mine').hidden=false; $('out').hidden=!me.email; $('wipe').hidden=!me.email&&!me.pics.length; $('mineMsg').textContent='';
    $('mineText').textContent=(me.email?'Logged in as '+me.email+'. ':'These are kept in this browser only. Log in to see them on your other devices. ')+(me.credits?'You have '+me.credits+' paid '+(me.credits===1?'picture':'pictures')+' left to use.':'');
    urls.splice(0).forEach(URL.revokeObjectURL); $('grid').textContent=''; if(!me.pics.length){ $('grid').innerHTML='<p style="color:var(--muted);grid-column:1/-1;">Nothing here yet.</p>'; }
    me.pics.forEach(function(p){ var c=document.createElement('div'), i=new Image(), t=document.createElement('p'), s=document.createElement('small'), b=document.createElement('button'), x=document.createElement('button'); c.className='pc'; i.alt='AI-made picture of '+(p.pet||'your pet'); t.textContent=p.pet||NAMES[p.scene]||'Your pet'; s.textContent=(p.pet?NAMES[p.scene]+', ':'')+'kept until '+new Date(p.expires).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); t.append(s);
      b.className='btn '+(p.paid?'btn-primary':'btn-quiet'); b.textContent=p.paid?'Download':me.credits?'Use a paid picture':'Remove watermark, '+me.offer.price; b.onclick=function(){ p.paid?get(p.id).catch(function(e){ $('mineMsg').textContent=e.message; }):buy(p.id,$('mineMsg')); };
      x.className='linky'; x.textContent='Delete'; x.style.fontSize='14px'; x.onclick=async function(){ if(x.dataset.sure){ await api('DELETE','pic/'+p.id); forget(p.id); return mine(); } x.dataset.sure=1; x.textContent='Tap again to delete for good'; };
      var v=document.createElement('button'); v.className='btn btn-quiet'; v.textContent='Make the video'; v.onclick=function(){ film(p,v,$('mineMsg')); };
      c.append(i,t,b,v,x); $('grid').append(c); i.style.opacity=0; show(i,p.id,p.paid).catch(function(){ }).then(function(){ i.style.opacity=1; }); });
    scrollTo(0,0); }
  function make(){ $('msg').textContent=''; $('mine').hidden=true; $('maker').hidden=$('facts').hidden=false; document.querySelector('.top').hidden=false; $('top').textContent=''; }
  function nav(){ $('navLog').hidden=!!(me&&me.email); }
  $('navPics').onclick=function(){ if(!busy){ mine().catch(function(e){ $('top').textContent=e.message; }); } }; $('back').onclick=function(){ if(last){ $('again').onclick(); } make(); };
  $('out').onclick=async function(){ await api('POST','logout').catch(function(){}); mem('cf_session',null); last=null; await mine(); };
  $('wipe').onclick=async function(){ if(!$('wipe').dataset.sure){ $('wipe').dataset.sure=1; $('wipe').textContent='Tap again to delete them all for good'; return; } delete $('wipe').dataset.sure; await api('DELETE','me'); forget(); mem('cf_session',null); $('wipe').textContent='Deleted. If you paid for something, we keep only the payment record.'; $('mineText').textContent=''; $('grid').textContent=''; me=null; nav(); };

  // Log in: email, then the code.
  var wait=false; function ask(){ $('stepMail').hidden=false; $('stepCode').hidden=true; $('dlgMsg').textContent=''; $('code').value=''; $('dlgGo').textContent='Send my code'; $('dlgText').textContent='No password. We email you a 6-digit code.'; $('dlg').showModal(); $('email').focus(); }
  $('navLog').onclick=$('save').onclick=ask; $('dlgNo').onclick=function(){ $('dlg').close(); }; $('codeNew').onclick=function(){ if(wait){ return; } $('code').value=''; $('stepMail').hidden=false; $('stepCode').hidden=true; $('logForm').requestSubmit(); };
  $('logForm').onsubmit=async function(e){ e.preventDefault(); if(wait){ return; } wait=true; $('dlgMsg').textContent=''; try{
      if($('stepCode').hidden){ await api('POST','code',{email:$('email').value}); $('stepMail').hidden=true; $('stepCode').hidden=false; $('dlgGo').textContent='Log in'; $('dlgText').textContent='We sent a code to '+$('email').value.trim()+'. It works for 10 minutes. Check spam too.'; $('code').focus(); }
      else { var r=await api('POST','login',{email:$('email').value,code:$('code').value}); mem('cf_session',r.token); $('dlg').close(); track('login'); me=await api('GET','me'); nav(); if(last&&$('mine').hidden){ result(); } else { await mine(); } }
    }catch(x){ $('dlgMsg').textContent=x.message; } wait=false; };

  // Start.
  function closed(){ $('maker').hidden=true; $('top').innerHTML='Instant pictures aren’t open yet. <a href="/#make">Use the photo form</a> and your free preview arrives by email within 24 hours.'; $('navPics').hidden=$('navLog').hidden=$('facts').hidden=true; }
  if(demo||mem('cf_tester')){ $('sample').hidden=false; $('sample').onclick=async function(){ var n=/^(dach|bwdog|orange|olddog|person)$/.test(Q.get('pet')||'')?'test/'+Q.get('pet'):'sample', b=await (await fetch('/instant/'+n+'.jpg')).blob(), t=new DataTransfer(); t.items.add(new File([b],'sample.jpg',{type:'image/jpeg'})); $('photo').files=t.files; $('photo').onchange(); }; }
  if(demo){ $('demo').hidden=false; await new Promise(function(r){ var s=document.createElement('script'); s.src='/instant/demo.js?v=2'; s.onload=r; document.head.append(s); }); }
  else if(!window.CF_API){ closed(); return; }
  var g=/^#get=([a-f0-9]{32})\.([a-f0-9]{40})$/.exec(window.CF_GET||''); if(g){ try{ var b=await api('GET','shared/'+g[1]+'/'+g[2]); $('big').src=URL.createObjectURL(b); $('tag').textContent='AI-made'; $('form').hidden=true; $('facts').hidden=true; var a=document.createElement('button'); a.className='btn btn-primary'; a.textContent='Download my picture'; a.onclick=function(){ save(b,'picture'); }; var w=document.createElement('div'); w.append(a); $('maker').append(w); document.querySelector('.top h1').textContent='Your finished picture'; document.querySelector('.top p').textContent='Full size, no watermark. Save it now, or open the link in your email again later.'; }catch(x){ $('top').textContent=x.message; } return; }
  try{ me=await api('GET','me'); nav(); if(!me.open){ closed(); return; } if(Q.get('paid')==='1'){ history.replaceState(null,'',location.pathname); if(paying().length){ await paid(); } else { $('top').textContent='Thank you! If you just paid, your finished picture is on its way to your email.'; } } else if(Q.get('mine')==='1'||(Q.get('login')==='1'&&me.email)){ await mine(); } else if(Q.get('login')==='1'){ ask(); } }catch(x){ $('top').textContent=x.message; }
})();
