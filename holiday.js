// Holiday hours, Dec 2026. Ends by itself: the 24-hour wording comes back on Dec 28, and the line goes after Dec 29 (Eastern time).
(function(){
  var now=Date.now(), back=Date.UTC(2026,11,28,5), end=Date.UTC(2026,11,30,5);
  if(now>=end){ return; }
  document.querySelectorAll('.holiday').forEach(function(p){
    p.textContent='Holiday hours: photos and orders sent before Monday, Dec 28 are answered by Tuesday, Dec 29.';
    p.style.cssText='border-left:4px solid #d9481f;padding:4px 0 4px 12px;margin:0 0 20px;max-width:620px;font-weight:600;font-size:16px;line-height:1.45;text-align:left;';
    p.hidden=false;
  });
  if(now>=back||location.pathname.indexOf('/terms')===0){ return; }
  var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT), n;
  while((n=w.nextNode())){
    if(n.nodeValue.indexOf('within 24 hours')>-1&&n.parentNode.nodeName!=='SCRIPT'){
      n.nodeValue=n.nodeValue.replace(/within 24 hours( of us getting your photos| after both photos)?/g,'by Tuesday, Dec 29');
    }
  }
})();
