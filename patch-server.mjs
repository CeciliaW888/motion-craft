import fs from 'node:fs';
const f=new URL('./server.mjs',import.meta.url);let s=fs.readFileSync(f,'utf8');
s=s.replace("const schema={","const encoders=new Map();\nconst schema={");
const anchor=" if(route==='/api/export'&&req.method==='POST')";
const extra=` if(route==='/api/browser-export/start'&&req.method==='POST'){
  const b=await body(req),p=read(b.id),d=dir(b.id),duration=p.scenes.reduce((n,s)=>n+s.duration,0),frames=Math.ceil(duration*24),jid=randomUUID();
  if(b.revision!==p.revision)throw Error('Save before export');
  if(encoders.size>1)throw Error('An export is already running');
  fs.mkdirSync(path.join(d,'out'),{recursive:true});
  const out=path.join(d,'out','studio-'+Date.now()+'.mp4');
  const args=['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','24','-i','pipe:0'];
  if(p.voice&&fs.existsSync(path.join(d,p.voice)))args.push('-i',path.join(d,p.voice),'-map','0:v','-map','1:a','-af','apad','-c:a','aac','-b:a','128k');else args.push('-an');
  args.push('-t',String(duration),'-c:v','libx264','-preset','fast','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart',out);
  const child=spawn('ffmpeg',args,{windowsHide:true,stdio:['pipe','ignore','pipe']});
  const j={id:jid,kind:'Browser export',project:p.id,status:'running',log:'OilKit preview frames → FFmpeg\n',started:Date.now(),frames:0,total:frames};jobs.set(jid,j);encoders.set(jid,child);
  child.stderr.on('data',c=>j.log+=c.toString());child.stdin.on('error',e=>j.log+=e.message);child.on('error',e=>{j.status='failed';j.log+=e.message;encoders.delete(jid)});
  child.on('close',code=>{encoders.delete(jid);if(code===0&&j.frames===frames){j.status='complete';j.url='/render/'+p.id+'/out/'+path.basename(out);j.log+='Completed '+frames+' frames.'}else{j.status='failed';j.log+='Encoder exited '+code+'; frames '+j.frames+'/'+frames}j.finished=Date.now()});
  return json(res,j);
 }
 if(route==='/api/browser-export/frames'&&req.method==='POST'){
  const jid=url.searchParams.get('id'),child=encoders.get(jid),j=jobs.get(jid);if(!child||!j||j.status!=='running')throw Error('Export not running');
  const count=Number(req.headers['x-frames']);if(!Number.isInteger(count)||count<1||count>48||j.frames+count>j.total)throw Error('Invalid frame count');
  let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>24*1024*1024)throw Error('Frame batch too large');chunks.push(c)}
  await new Promise((resolve,reject)=>child.stdin.write(Buffer.concat(chunks),e=>e?reject(e):resolve()));j.frames+=count;
  return json(res,{frames:j.frames,total:j.total});
 }
 if(route==='/api/browser-export/end'&&req.method==='POST'){
  const b=await body(req),child=encoders.get(b.id),j=jobs.get(b.id);if(!child||j.frames!==j.total)throw Error('Missing frames');j.status='encoding';child.stdin.end();return json(res,j);
 }
 if(route==='/api/browser-export/cancel'&&req.method==='POST'){
  const b=await body(req),child=encoders.get(b.id);if(child)child.kill();return json(res,{ok:true});
 }
`;
s=s.replace(anchor,extra+anchor);
s=s.replace("'render',d,'--ratio','16:9','--out'","'render',d,'--export','--fps','24','--width','1280','--height','720','--jobs','2','--out'");
fs.writeFileSync(f,s);
