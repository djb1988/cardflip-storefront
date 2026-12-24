/* Finds the animal in a 320x320 picture. Runs on the visitor's own device; nothing is sent anywhere. */
importScripts('ort.wasm.min.js');
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = self.location.href.replace(/[^/]*$/, '');
var ready = null;
function load(){ return ready || (ready = ort.InferenceSession.create(ort.env.wasm.wasmPaths + 'u2netp.onnx', {executionProviders:['wasm']})
  .catch(function(e){ ready = null; throw e; })); }
onmessage = async function(ev){
  try{
    var s = await load();
    if(!ev.data.px){ postMessage({loaded:true}); return; }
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
    postMessage({id:ev.data.id, mask:m, peak:hi}, [m.buffer]);
  }catch(e){ postMessage({id:ev.data&&ev.data.id, error:String(e&&e.message||e)}); }
};
