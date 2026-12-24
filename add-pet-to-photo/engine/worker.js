/* Finds the animal in a 320x320 picture. Runs on the visitor's own device; nothing is sent anywhere. */
importScripts('ort.wasm.min.js');
var BASE = self.location.href.replace(/[^/]*$/, ''), SIZE = {'ort-wasm-simd-threaded.wasm':12666427, 'u2netp.onnx':4574861}, got = {}, shown = -1, ready = null;
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = BASE;
function tell(){
  var a = 0, b = 0; Object.keys(SIZE).forEach(function(k){ a += Math.min(got[k]||0, SIZE[k]); b += SIZE[k]; });
  var p = Math.floor(a/b*100); if(p !== shown){ shown = p; postMessage({progress:p}); }
}
async function get(name){
  got[name] = 0;
  var r = await fetch(BASE + name); if(!r.ok) throw new Error('download');
  if(!r.body || !r.body.getReader){ var whole = await r.arrayBuffer(); got[name] = SIZE[name]; tell(); return new Uint8Array(whole); }
  var rd = r.body.getReader(), parts = [], n = 0, c;
  while(!(c = await rd.read()).done){ parts.push(c.value); n += c.value.length; got[name] = n; tell(); }
  if(n < SIZE[name]*.9) throw new Error('download');
  var out = new Uint8Array(n), at = 0; parts.forEach(function(p){ out.set(p, at); at += p.length; }); return out;
}
function load(){
  return ready || (ready = (async function(){
    var f; try{ f = await Promise.all([get('ort-wasm-simd-threaded.wasm'), get('u2netp.onnx')]); }catch(e){ throw new Error('download'); }
    ort.env.wasm.wasmBinary = f[0].buffer;
    var s = await ort.InferenceSession.create(f[1], {executionProviders:['wasm']}); postMessage({ready:true}); return s;
  })().catch(function(e){ ready = null; shown = -1; throw e; }));
}
onmessage = async function(ev){
  var id = ev.data.id;
  try{
    var s = await load(); if(!ev.data.px) return;
    var px = ev.data.px, n = 320*320, x = new Float32Array(n*3), max = 1, i;
    for(i=0;i<n*4;i++){ if(i%4!==3 && px[i]>max) max = px[i]; }
    for(i=0;i<n;i++){
      x[i]     = (px[i*4]/max   - .485)/.229;
      x[i+n]   = (px[i*4+1]/max - .456)/.224;
      x[i+2*n] = (px[i*4+2]/max - .406)/.225;
    }
    var feeds = {}; feeds[s.inputNames[0]] = new ort.Tensor('float32', x, [1,3,320,320]);
    var out = (await s.run(feeds))[s.outputNames[0]].data, lo = Infinity, hi = -Infinity;
    for(i=0;i<n;i++){ if(out[i]<lo) lo = out[i]; if(out[i]>hi) hi = out[i]; }
    var m = new Float32Array(n); for(i=0;i<n;i++) m[i] = (out[i]-lo)/((hi-lo)||1);
    postMessage({id:id, mask:m, peak:hi}, [m.buffer]);
  }catch(e){ postMessage({id:id, error:String(e&&e.message||e)}); }
};
