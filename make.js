/* Cardflip home page: pick a scene, add a photo, send it, pay. Photos go to our inbox through FormSubmit; money goes through Stripe's own page. */
(function(){
  'use strict';
  var $=function(i){ return document.getElementById(i); }, all=function(s){ return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var S=window.CF_SCENES, Q=new URLSearchParams(location.search), PAY=['','https://buy.stripe.com/00w00c80ketq8Xe6kx9ws0p','https://buy.stripe.com/4gM14gdkEbhegpGgZb9ws0v'], PRICE=['','$2.99','$8.97'];
  var OLD={job:'boss',two_ages:'own'}, TWO='Then and now: my pet today beside themselves when they were little';
  var form=$('previewForm'), photo=$('photo'), second=$('scene'), where=$('where'), msg=$('formMsg'), send=$('send'), busy=null, scene='', ages=false, state='idle', timer=0;
  function track(n,p){ if(window.gtag){ gtag('event',n,p||{}); } }
  function paying(){ return [0,1,2].filter(function(i){ return form.order_type[i].checked; })[0]||0; } // 0 free preview, 1 one picture, 2 three pictures
  function label(){ var p=paying(); send.textContent=p?'Continue to payment, '+PRICE[p]:'Get my free preview'; $('moreScenes').hidden=p!==2; $('s2').disabled=$('s3').disabled=p!==2; quick(); }
  function quick(){ var on=!!S[scene]&&paying()!==2; $('quick').hidden=!on; if(on){ $('quickGo').href='/instant/?scene='+scene; } }
  ['s2','s3'].forEach(function(id){ var o=['Surprise me']; Object.keys(S).forEach(function(k){ o.push(S[k][0]); }); o.forEach(function(t){ $(id).add(new Option(t,t)); }); });

  function pick(k,quiet){
    if(k!=='own'&&!S[k]){ return; } scene=k; var own=k==='own';
    all('.th').forEach(function(b){ var on=b.dataset.pick===k; b.setAttribute('aria-pressed',String(on)); if(on&&b.parentNode.scrollTo){ b.parentNode.scrollTo({left:b.offsetLeft-b.parentNode.offsetLeft-90,behavior:'smooth'}); } });
    $('ownBox').hidden=!own; where.required=own; quick();
    if(!own){ where.value=''; ages=false; seconds(); $('bg').src='/scenes/'+k+'.webp'; }
    $('bgTag').hidden=false; $('what').textContent=own?'Your idea, your pet':S[k][0];
    if(!quiet){ track('scene_pick',{scene:k}); }
  }
  function seconds(){ $('sceneLabel').textContent=ages?'Add the photo from the other age':'Add a second photo'; $('sceneHint').textContent=ages?'One of them now, one from when they were little':'Your living room, your family, a trip they missed'; if(ages){ $('more').open=true; } }

  all('[data-pick]').forEach(function(b){ b.addEventListener('click',function(){ reset(); pick(b.dataset.pick); if(b.dataset.pick==='own'&&b.classList.contains('th')){ where.focus(); } }); });
  all('[data-start]').forEach(function(b){ b.addEventListener('click',function(){ track('preview_start',{place:b.dataset.start}); if(b.getAttribute('href')==='#make'){ reset(); form.order_type[+(b.dataset.paynow||0)].checked=true; label(); } }); });
  all('input[name=order_type]').forEach(function(r){ r.addEventListener('change',label); });

  // Shrink big phone photos in the browser, so they fit the form's 10 MB limit, and show what was picked.
  function wire(input,box,name){
    var ic=box.querySelector('.ic'), b=box.querySelector('b'), hint=box.querySelector('span span'), first=[b.textContent,hint.textContent];
    function show(){
      var f=input.files[0], old=box.querySelector('img'); if(old){ URL.revokeObjectURL(old.src); old.remove(); } msg.textContent='';
      ic.hidden=!!f; b.textContent=f?'Looking good':first[0]; hint.textContent=f?'Tap to change it':first[1];
      if(!f){ if(input===photo){ $('mine').hidden=true; } return; }
      if(!/^image\/(jpeg|png)$/.test(f.type)){ input.value=''; show(); msg.textContent='That file isn’t a JPG or PNG photo. Please pick another one.'; return; }
      var u=URL.createObjectURL(f), im=new Image(); im.alt=''; im.src=u; box.insertBefore(im,box.firstChild);
      if(input===photo){ $('mine').src=u; $('mine').hidden=false; track('photo_added'); }
      if(f.size>2.5e6){ busy=Promise.all([busy,(async function(){ try{
        var bmp=await createImageBitmap(f), k=Math.min(1,2600/Math.max(bmp.width,bmp.height)), c=document.createElement('canvas'); c.width=Math.round(bmp.width*k); c.height=Math.round(bmp.height*k); c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
        var blob=await new Promise(function(r){ c.toBlob(r,'image/jpeg',.9); }), dt=new DataTransfer(); dt.items.add(new File([blob],name,{type:'image/jpeg'})); if(input.files[0]===f){ input.files=dt.files; }
      }catch(e){} })()]); }
    }
    input.addEventListener('change',show);
    ['dragover','dragleave','drop'].forEach(function(t){ box.addEventListener(t,function(e){ box.classList.toggle('over',t==='dragover'); }); });
    return show;
  }
  var showPet=wire(photo,$('dropPet'),'pet-photo.jpg'), showSecond=wire(second,$('dropScene'),'second-photo.jpg');

  function code(){ var a='ABCDEFGHJKMNPQRSTUVWXYZ23456789', r=new Uint8Array(6); crypto.getRandomValues(r); return 'CF-'+Array.from(r,function(x){ return a[x%a.length]; }).join(''); }
  function payUrl(){ return PAY[paying()]+'?client_reference_id='+encodeURIComponent($('order').value)+'&prefilled_email='+encodeURIComponent($('email').value); }
  function twice(){ if(paying()!==2){ return false; } var a=[scene==='own'?'':S[scene]?S[scene][0]:'',$('s2').value,$('s3').value].filter(function(x){ return x&&x!=='Surprise me'; }); return a.some(function(x,n){ return a.indexOf(x)!==n; }); }
  var DUP='You picked the same scene twice. Choose three different ones, or “Surprise me”.';
  ['s2','s3'].forEach(function(id){ $(id).addEventListener('change',function(){ msg.textContent=twice()?DUP:''; }); });
  function fail(t){ clearTimeout(timer); state='idle'; send.disabled=false; label(); msg.textContent=t; second.disabled=false; where.disabled=false; }

  form.addEventListener('submit',async function(e){
    e.preventDefault(); if(state!=='idle'){ return; } msg.textContent='';
    if(!scene){ fail('Pick a scene first, or tap “My own idea”.'); $('strip').scrollIntoView({block:'center'}); return; }
    if(twice()){ fail(DUP); $('s2').focus(); return; }
    if(ages&&!second.files[0]){ fail('Please add the photo of them at the other age.'); $('more').open=true; return; }
    state='sending'; send.disabled=true; send.textContent='Sending your photo…'; if(busy){ await busy; }
    if((photo.files[0]?photo.files[0].size:0)+(second.files[0]?second.files[0].size:0)>9.5e6){ fail('Those photos are too large to send here. Please pick smaller ones.'); return; }
    if(scene!=='own'){ where.value=S[scene][1]; }
    var pay=paying(); if(!$('order').value){ $('order').value=code(); }
    $('subject').value='Free preview request'+(pay===2?', PAY NOW THREE':pay?', PAY NOW':'')+', '+$('order').value;
    try{ localStorage.setItem('cf_order',JSON.stringify({code:$('order').value,pet:$('pet').value,at:Date.now()})); }catch(x){}
    track('preview_submit',{scene:scene,type:pay?(pay===2?'pay_three':'pay_now'):'free'});
    if(!second.files[0]){ second.disabled=true; }
    $('next').value='https://getcardflip.com/sent.html'; form.target='sender'; state='waiting'; form.submit();
    timer=setTimeout(function(){ if(state==='waiting'){ unsure(); } },90000);
  });
  function unsure(){ fail('We couldn’t confirm that your photo arrived. Check your connection and press the button again. If it keeps happening, send the photo to contact@getcardflip.com with the code '+$('order').value+'.'); }
  // FormSubmit sends the hidden frame on to /sent.html, our own page, once it has the photo.
  window.addEventListener('message',function(e){ if(e.origin===location.origin&&e.data==='cf-sent'&&state==='waiting'&&e.source===$('sender').contentWindow){ sent(); } });

  function sent(){
    clearTimeout(timer); state='done'; second.disabled=false; var pay=paying(), name=$('pet').value.trim()||'your pet';
    track('photo_received',{type:pay?(pay===2?'pay_three':'pay_now'):'free'});
    $('doneCode').textContent=$('order').value; $('payBtn').hidden=!pay; $('payBtn').textContent='Pay '+PRICE[pay]; $('play').hidden=pay;
    $('doneHead').textContent=pay?'Photo’s in. One step left.':'We’ve got '+name+'.';
    $('doneText').textContent=pay?'Pay on Stripe’s secure page and we start on '+(pay===2?'your three pictures.':'the finished picture.'):'Your free preview is on its way to '+$('email').value+'.';
    var L=pay?[['ok','Your photo and scene are with us'],['','Pay '+PRICE[pay]+' on the next page'],['',pay===2?'A person checks each picture':'A person checks the finished picture'],['',pay===2?'They’re in your inbox within 24 hours, each with its video':'It’s in your inbox within 24 hours, with its video']]:[['ok','Your photo and scene are with us'],['','AI makes the picture, a person checks it'],['','Your preview arrives by email within 24 hours. Check spam too'],['','Love it? Pay $2.99 from the email. If not, do nothing']];
    $('doneLine').textContent=''; L.forEach(function(x){ var li=document.createElement('li'); li.className=x[0]; li.textContent=x[1]; li.style.display='grid'; $('doneLine').appendChild(li); });
    form.hidden=true; $('done').hidden=false; $('done').focus({preventScroll:true}); $('done').scrollIntoView({block:'center',behavior:'smooth'});
  }
  function reset(){ if(state!=='done'){ return; } state='idle'; $('order').value=''; send.disabled=false; label(); $('done').hidden=true; form.hidden=false; }
  $('payBtn').addEventListener('click',function(){ track('checkout_click',{link:PAY[paying()],scene:scene}); setTimeout(function(){ location.assign(payUrl()); },150); });
  $('again').addEventListener('click',function(){ reset(); $('make').scrollIntoView(); });
  window.addEventListener('pageshow',function(){ if(state!=='done'&&state!=='waiting'){ send.disabled=false; second.disabled=false; label(); } });

  // Links: /?scene=spa#make opens with that scene picked, /?where=On%20Wall%20Street#make with that place written in.
  var want=Q.get('scene')||''; if(want==='two_ages'){ ages=true; pick('own',1); where.value=TWO; seconds(); } else if(Q.get('where')){ pick('own',1); where.value=Q.get('where').slice(0,200); } else { pick(S[want]?want:OLD[want]||'own',1); }
  where.addEventListener('input',function(){ if(ages){ ages=false; seconds(); } });
  if(Q.get('pay')==='now'){ form.order_type[1].checked=true; } label();
  if(photo.files.length){ showPet(); } if(second.files.length){ showSecond(); }
  if(location.hash==='#preview'||location.hash==='#make'){ $('make').scrollIntoView(); }

  // First screen: change the pair every few seconds.
// The first card: a real photo flips into the finished picture, then the next pet comes round.
  var box=document.getElementById('show'), F=[['earth','Pushed Earth off the shelf.'],['space','Nobody saw who threw it.'],['stadium','Sold out by one cat.'],['long','The back half is on its way.']];
  if(box&&window.CSS&&CSS.supports('transform-style','preserve-3d')&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    var step=1, turn=0, flip=document.createElement('div'), faces=['f','b'].map(function(c){ var d=document.createElement('div'); d.className='face '+c; d.innerHTML='<img width="660" height="880" alt=""><b></b><i></i>'; flip.appendChild(d); return d; });
    flip.className='flip'; flip.setAttribute('aria-hidden','true');
    var fill=function(d,n){ var f=F[(n>>1)%F.length], ai=n%2===1; d.classList.toggle('ai',ai); d.querySelector('b').textContent=ai?'AI-made example':'Real photo'; d.querySelector('i').textContent=ai?f[1]:'One normal photo.'; var im=d.querySelector('img'); im.src='/scenes/'+(ai?'':'before-')+f[0]+'.webp'; return im.decode?im.decode().catch(function(){}):Promise.resolve(); };
    var next=function(){ if(document.hidden){ setTimeout(next,1500); return; } step++; turn++; fill(faces[turn%2],step).then(function(){ flip.style.transform='rotateY('+(turn*180)+'deg)'; setTimeout(next,step%2?4000:2300); }); };
    fill(faces[0],1).then(function(){ box.appendChild(flip); box.classList.add('live'); setTimeout(next,2600); });
  }
  // The example video plays while it's in view.
  var v=all('video[data-loop]'); if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion:reduce)').matches){ v.forEach(function(x){ x.controls=true; }); return; }
  var o=new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.play().catch(function(){ e.target.controls=true; }); } else { e.target.pause(); } }); },{threshold:.4}); v.forEach(function(x){ o.observe(x); });
})();
