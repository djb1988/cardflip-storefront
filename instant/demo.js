/* Stand-in for the server, for trying the page. Nothing leaves the browser. */
(function(){
  var pics=[], email=null, credits=0, tries=2, WAIT=function(ms){ return new Promise(function(r){ setTimeout(r,ms); }); };
  async function pic(s,mark){ var i=new Image(); i.src='/scenes/'+s+'.webp'; await i.decode(); var c=document.createElement('canvas'); c.width=660; c.height=880; var x=c.getContext('2d'); x.drawImage(i,0,0,660,880); if(mark){ x.rotate(-.42); x.font='bold 25px sans-serif'; x.fillStyle='rgba(255,255,255,.55)'; for(var a=-500;a<1100;a+=290){ for(var b=0;b<1300;b+=150){ x.fillText('getcardflip.com',a+(b%300?120:0),b); } } } return new Promise(function(r){ c.toBlob(r,'image/jpeg',.9); }); }
  function no(t){ throw new Error(t); }
  window.CF_DEMO=async function(m,p,body){
    var a=p.split('/'); await WAIT(250);
    if(m==='PAY'){ await WAIT(1200); if(body){ credits+=2; } pics.find(function(x){ return x.id===p; }).paid=1; return {}; }
    if(p==='make'){ if(!tries){ no('You’ve used today’s free tries. Come back tomorrow. You can still use the photo form on our home page, and a person makes your preview within 24 hours.'); } await WAIT(6000); tries--; var n={id:'demo'+pics.length,scene:body.get('scene'),pet:body.get('pet'),paid:0,expires:Date.now()+2592e6}; pics.unshift(n); return {id:n.id,scene:n.scene,pet:n.pet,sure:true,left:tries}; }
    if(p==='me'&&m==='GET'){ var f=!pics.some(function(x){ return x.paid; }); return {email:email,credits:credits,pics:pics,open:true,offer:{link:'demo',three:'demo',price:f?'$2.99':'$3.99'}}; }
    if(p==='me'){ pics=[]; email=null; return {}; } if(p==='logout'){ email=null; return {}; }
    if(p==='code'){ if(!/@.+\./.test(body.email)){ no('That email address doesn’t look right.'); } return {}; }
    if(p==='login'){ if(!/^\d{6}$/.test(body.code)){ no('That code is wrong or too old. Check it, or ask for a new one. (In this test, any six digits work.)'); } email=body.email; return {token:'0'}; }
    if(a[0]==='pic'){ if(m==='DELETE'){ pics=pics.filter(function(x){ return x.id!==a[1]; }); return {}; } var q=pics.find(function(x){ return x.id===a[1]; }); if(a[2]==='unlock'){ q.paid=1; credits--; return {}; } return pic(q.scene,!a[2]); }
  };
})();
