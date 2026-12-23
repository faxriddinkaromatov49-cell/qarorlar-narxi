// Pictures of a car from fixed cameras, with the site's own engine.
// node look.cjs BASE car OUTPREFIX [views, comma separated] [WxH]    BASE = the folder of the repo served over http
const { chromium } = require('playwright'); const { execSync } = require('child_process');
(async()=>{ const [,,base,car,pre,views='front34,side,rear34,front,top,lamp,wheel',size='1200x760']=process.argv; const [w,h]=size.split('x').map(Number);
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:w,height:h}}); p.on('pageerror',e=>console.log('pageerror',e.message)); p.on('console',m=>{ if(/error|warn/.test(m.type())&&!/GPU stall|GL Driver/.test(m.text())) console.log(m.type(),m.text().slice(0,300)); });
 await p.goto(`${base}/tools/cars3d/look.html?car=${car}`,{waitUntil:'load'}); await p.waitForFunction(()=>window.look&&window.look.ok,null,{timeout:60000});
 console.log(JSON.stringify(await p.evaluate(()=>window.look.info())));
 for(const v of views.split(',')){ await p.evaluate((v)=>window.look.view(v),v); await p.screenshot({path:`${pre}_${v}.png`}); }
 await b.close(); })();
