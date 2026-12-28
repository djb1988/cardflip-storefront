/* The photo form on Cardflip's other pages. A page puts <div data-request="kind"></div> where the form goes.
   Photos go to our inbox through FormSubmit, inside a hidden frame; /sent.html tells this page they arrived. */
(function(){
  'use strict';
  var FREE='Your free preview arrives by email within 24 hours. If you don’t see it, check your spam folder.';
  var K={
    missed:{photos:['The photo they missed','A clear photo of your pet'],need:2,name:'Your pet’s name',ask:'Where would they be?',eg:'At Grandma’s feet',btn:'Get my free preview',done:'We’ve got your photos.',next:FREE+' If you love it, the finished picture is $2.99.'},
    wedding:{photos:['Your wedding photo','A clear photo of your dog or cat'],need:2,name:'Your pet’s name',ask:'Where would they be?',eg:'Sitting next to the bride, in a bow tie',btn:'Get my free preview',done:'We’ve got your photos.',next:FREE+' If you love it, the finished picture is $2.99.'},
    memorial:{photos:['A photo of them','Another photo','Another photo','A photo of the place or people'],need:1,name:'Their name',ask:'Where would you like to see them?',eg:'In the garden, in the sun',btn:'Send their photos',done:'Thank you. We have their photos.',next:'A preview will arrive by email within 24 hours. You don’t have to do anything after that.'},
    family:{photos:['First person or pet','Second person or pet','Third','Fourth','Fifth','Sixth'],need:2,ask:'Who should be in it, and where?',eg:'Mom, Dad and Rex, on a porch in summer',btn:'Get my free preview',done:'We’ve got your photos.',next:FREE+' If you love it, the finished picture is $2.99 with two people or pets in it, and $2.99 for each extra one.'},
    remove:{photos:['The photo'],need:1,ask:'Who should go?',eg:'The man in the red shirt, on the left',btn:'Continue to payment, $2.99',done:'Photo’s in. One step left.',next:'Pay on Stripe’s secure page. The finished photo comes back by email within 24 hours. If we can’t make it look right, we refund you.',pay:'https://buy.stripe.com/5kQfZabcwgBya1i7oB9ws0c',price:'$2.99'},
    ride:{photos:['Your car or boat'],need:1,ask:'Which scene?',eg:'A mountain road at golden hour',btn:'Get my free preview',done:'We’ve got your photo.',next:FREE+' If you love it, the HD poster is $2.99.'},
    team:{photos:['One pet from your team'],need:1,name:'Pet’s name',ask:'Their funny job title',eg:'Head of Security',btn:'Get one portrait free',done:'We’ve got the photo.',next:'Your free portrait arrives by email within 24 hours.'},
    home:{photos:['The pet','The home'],need:2,name:'Name for the card',ask:'Anything we should know?',eg:'They sit on the front steps',btn:'Get my first one free',done:'We’ve got both photos.',next:'Your free picture arrives by email within 24 hours.'},
    daycare:{photos:['One dog’s photo'],need:1,name:'The dog’s name',ask:'Your business name',eg:'Happy Tails Daycare',btn:'Get one card free',done:'We’ve got the photo.',next:'Your free card arrives by email within 24 hours.'}
  };
  function el(t,a,kids){ var e=document.createElement(t); Object.keys(a||{}).forEach(function(k){ if(k==='text'){ e.textContent=a[k]; } else if(a[k]===true){ e.setAttribute(k,''); } else if(a[k]!==false){ e.setAttribute(k,a[k]); } }); (kids||[]).forEach(function(c){ e.appendChild(c); }); return e; }
  function track(n,p){ if(window.gtag){ gtag('event',n,p); } }
  function code(){ var a='ABCDEFGHJKMNPQRSTUVWXYZ23456789', r=new Uint8Array(6); crypto.getRandomValues(r); return 'CF-'+Array.from(r,function(x){ return a[x%a.length]; }).join(''); }
  async function shrink(f){ if(f.size<1.4e6){ return f; } try{ var b=await createImageBitmap(f), k=Math.min(1,2200/Math.max(b.width,b.height)), c=document.createElement('canvas'); c.width=Math.round(b.width*k); c.height=Math.round(b.height*k); c.getContext('2d').drawImage(b,0,0,c.width,c.height); var o=await new Promise(function(r){ c.toBlob(r,'image/jpeg',.88); }); return new File([o],f.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}); }catch(e){ return f; } }

  document.querySelectorAll('[data-request]').forEach(function(box,n){
    var kind=box.dataset.request, c=K[kind]; if(!c){ return; } box.textContent='';
    var frame='rq'+n, order='', state='idle', timer=0, files=[];
    function hidden(k,v){ return el('input',{type:'hidden',name:k,value:v}); }
    var subj=hidden('_subject',''), oc=hidden('order_code','');
    var form=el('form',{class:'rq',action:'https://formsubmit.co/contact@getcardflip.com',method:'POST',enctype:'multipart/form-data',target:frame},[subj,hidden('_template','table'),hidden('_next','https://getcardflip.com/sent.html'),hidden('_captcha','false'),oc,hidden('page',kind),el('input',{class:'rq-hp',type:'text',name:'_honey',tabindex:'-1',autocomplete:'off','aria-hidden':'true'})]);
    var grid=el('div',{class:'rq-photos'});
    c.photos.forEach(function(t,i){
      var input=el('input',{type:'file',name:i?'photo_'+(i+1):'photo',accept:'image/jpeg,image/png',required:i<c.need,'aria-label':t}), b=el('b',{text:t}), s=el('span',{text:i<c.need?'Tap to add':'Optional'}), lab=el('label',{class:'rq-drop'},[input,el('i',{'aria-hidden':'true',text:'+'}),el('span',{},[b,s])]);
      input.addEventListener('change',function(){ var f=input.files[0], im=lab.querySelector('img'); if(im){ URL.revokeObjectURL(im.src); im.remove(); } msg.textContent=''; if(f&&!/^image\/(jpeg|png)$/.test(f.type)){ input.value=''; f=null; msg.textContent='That file isn’t a JPG or PNG photo. Please pick another one.'; } lab.classList.toggle('has',!!f); s.textContent=f?'Tap to change it':i<c.need?'Tap to add':'Optional'; if(f){ im=new Image(); im.alt=''; im.src=URL.createObjectURL(f); lab.insertBefore(im,lab.firstChild); track('photo_added',{page:kind}); } });
      files.push(input); grid.appendChild(lab);
    });
    form.appendChild(grid);
    function field(id,t,node){ node.id=frame+id; return el('div',{},[el('label',{for:frame+id,text:t}),node]); }
    var email=el('input',{type:'email',name:'email',autocomplete:'email',placeholder:'you@example.com',required:true}), row=el('div',{class:'rq-row'});
    if(c.name){ row.appendChild(field('n',c.name,el('input',{type:'text',name:'pet_name',maxlength:'60',autocomplete:'off',required:true}))); }
    row.appendChild(field('e','Your email',email)); 
    form.appendChild(field('w',c.ask,el('textarea',{name:'what_they_want',rows:'2',maxlength:'400',placeholder:c.eg,required:kind!=='home'}))); form.appendChild(row);
    var msg=el('p',{class:'rq-msg',role:'alert'}), send=el('button',{class:'btn btn-primary',type:'submit',text:c.btn});
    form.appendChild(msg); form.appendChild(send);
    form.appendChild(el('p',{class:'rq-hint'},[document.createTextNode('Big photos are made smaller for you. Together they can be up to 9.5 MB. Send only photos you may use. We use them only for your picture and delete our copies after delivery. The form service that passes them to us keeps entries for 30 days. '),el('a',{href:'/privacy.html',text:'Privacy'})]));
    var done=el('div',{class:'rq-done',tabindex:'-1',hidden:true}), fr=el('iframe',{name:frame,title:'Sending your photos',hidden:true});
    box.appendChild(form); box.appendChild(done); box.appendChild(fr);
    function back(t){ clearTimeout(timer); state='idle'; send.disabled=false; send.textContent=c.btn; msg.textContent=t; files.forEach(function(f){ f.disabled=false; }); }
    form.addEventListener('submit',async function(e){
      e.preventDefault(); if(state!=='idle'){ return; } state='busy'; send.disabled=true; send.textContent='Sending…'; msg.textContent='';
      var total=0; for(var i=0;i<files.length;i++){ var f=files[i].files[0]; if(!f){ files[i].disabled=true; continue; } var g=await shrink(f); if(g!==f){ var dt=new DataTransfer(); dt.items.add(g); files[i].files=dt.files; } total+=g.size; }
      if(total>9.5e6){ back('Those photos are too large to send here. Please pick smaller ones.'); return; }
      order=order||code(); oc.value=order; subj.value='Free preview request, '+kind+(c.pay?', PAY NOW':'')+', '+order; state='waiting'; track('preview_submit',{page:kind}); form.submit();
      timer=setTimeout(function(){ if(state==='waiting'){ back('We couldn’t confirm that your photos arrived. Check your connection and press the button again. If it keeps happening, send them to contact@getcardflip.com with the code '+order+'.'); } },90000);
    });
    window.addEventListener('message',function(e){
      if(e.origin!==location.origin||e.data!=='cf-sent'||state!=='waiting'||e.source!==fr.contentWindow){ return; }
      clearTimeout(timer); state='done'; track('photo_received',{page:kind});
      done.textContent=''; [el('h3',{text:c.done}),el('p',{text:c.next}),el('p',{class:'rq-code',text:'Order code: '+order})].forEach(function(x){ done.appendChild(x); });
      if(c.pay){ var p=el('button',{class:'btn btn-primary',type:'button',text:'Pay '+c.price}); p.addEventListener('click',function(){ track('checkout_click',{link:c.pay}); setTimeout(function(){ location.assign(c.pay+'?client_reference_id='+order+'&prefilled_email='+encodeURIComponent(email.value)); },150); }); done.appendChild(p); }
      form.hidden=true; done.hidden=false; done.focus({preventScroll:true}); done.scrollIntoView({block:'center',behavior:'smooth'});
    });
  });
})();
