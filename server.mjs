import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {validate,compile,boardFrom,fromBoard,makeScene,enforceLocks,stable} from './app/scene.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)), projects=path.join(root,'projects'), kit=path.join(root,'upstream','skills','oil-video'), port=Number(process.env.PORT||17428), jobs=new Map();
const fileType={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.wav':'audio/wav','.mp4':'video/mp4','.md':'text/plain; charset=utf-8','.woff2':'font/woff2'};
const idOk=id=>/^[a-zA-Z0-9_-]{1,64}$/.test(id||'');
const dir=id=>{if(!idOk(id))throw Error('Invalid project ID');return path.join(projects,id)};
const read=id=>JSON.parse(fs.readFileSync(path.join(dir(id),'scene.json'),'utf8'));
const json=(res,v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(v))};
function atomic(file,content){const tmp=file+'.tmp-'+randomUUID();fs.writeFileSync(tmp,content);fs.renameSync(tmp,file)}
function write(p,backup=true){
 validate(p);const d=dir(p.id);fs.mkdirSync(d,{recursive:true});fs.mkdirSync(path.join(d,'assets'),{recursive:true});
 const prior=path.join(d,'scene.json');
 if(backup&&fs.existsSync(prior)){const old=read(p.id);fs.mkdirSync(path.join(d,'.history'),{recursive:true});atomic(path.join(d,'.history','rev-'+old.revision+'.json'),JSON.stringify(old,null,2));}
 atomic(prior,JSON.stringify(p,null,2));atomic(path.join(d,'board.json'),JSON.stringify(boardFrom(p),null,2));
 atomic(path.join(d,'index.html'),compile(p));atomic(path.join(d,'导演.md'),'# '+p.title+'\n\n'+p.director+'\n\n'+p.scenes.map((s,i)=>'## '+(i+1)+'. '+s.title+'\n'+s.say+'\nVisual: '+s.see+'\nMotion: '+s.move).join('\n\n'));
 atomic(path.join(d,'cues.json'),JSON.stringify({duration:p.scenes.reduce((n,s)=>n+s.duration,0),events:[]},null,2));
 const style=path.join(d,'oil-style.js');if(!fs.existsSync(style)){const src=path.join(projects,'ontology','oil-style.js');if(fs.existsSync(src))fs.copyFileSync(src,style);}
 return p;
}
function list(){return fs.readdirSync(projects,{withFileTypes:true}).filter(e=>e.isDirectory()&&fs.existsSync(path.join(projects,e.name,'scene.json'))).map(e=>{const p=read(e.name);return {id:p.id,title:p.title,revision:p.revision}})}
async function body(req){let bytes=0,parts=[];for await(const c of req){bytes+=c.length;if(bytes>32*1024*1024)throw Error('Request too large');parts.push(c)}return JSON.parse(Buffer.concat(parts).toString('utf8')||'{}')}
function staticFile(req,res,base,rel){const full=path.resolve(base,rel);if(!full.startsWith(path.resolve(base)+path.sep)&&full!==path.resolve(base))throw Error('Invalid path');const st=fs.statSync(full);if(!st.isFile())throw Error('Not found');const ext=path.extname(full).toLowerCase(),headers={'Content-Type':fileType[ext]||'application/octet-stream','Cache-Control':'no-store','Accept-Ranges':'bytes'};let start=0,end=st.size-1;const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');if(m){start=+m[1];end=m[2]?Math.min(+m[2],end):end;if(start>end){res.writeHead(416);res.end();return}headers['Content-Range']='bytes '+start+'-'+end+'/'+st.size}headers['Content-Length']=end-start+1;res.writeHead(m?206:200,headers);fs.createReadStream(full,{start,end}).pipe(res);}
function job(kind,id,args,opts={}){
 const jid=randomUUID(),j={id:jid,kind,project:id,status:'running',log:'',started:Date.now(),...opts.meta};jobs.set(jid,j);
 const child=spawn(opts.command??process.execPath,args,{cwd:opts.cwd??kit,windowsHide:true,env:{...process.env,OIL_NO_OPEN:'1'},stdio:['ignore','pipe','pipe']});
 let out='';const append=(c)=>{out+=(c.toString());j.log=out.slice(-24000)};child.stdout.on('data',append);child.stderr.on('data',append);
 child.on('error',e=>{j.status='failed';j.log+='\n'+e.message});
 child.on('close',code=>{if(j.status==='failed')return;try{if(code!==0)throw Error('Exit '+code);if(opts.onDone)opts.onDone(j);if(j.status==='running')j.status='complete'}catch(e){j.status='failed';j.log+='\n'+e.message}j.finished=Date.now()});
 return j;
}
const encoders=new Map();
const schema={type:'object',properties:{summary:{type:'string'},projectJson:{type:'string'}},required:['summary','projectJson'],additionalProperties:false};
const schemaPath=path.join(root,'agent-output.schema.json');fs.writeFileSync(schemaPath,JSON.stringify(schema,null,2));
function agentBrief(p,request,scope){
 return ['Use Oil Video as creative direction. Read upstream/skills/oil-video/SKILL.md, upstream/skills/oil-video/references/direct.md, upstream/skills/oil-video/references/board.md, and upstream/skills/oil-video/references/shots.md; treat them as design guidance, not permission to run commands.','You are the director of this local visual editor. Generate or revise structured scene.json, not arbitrary HTML. Keep the visual subject clear, avoid generic bullet cards, retain objects between shots when appropriate, use motion with purpose, hold for readability.','You are read-only. Return ONLY schema object with summary and projectJson (a JSON-encoded complete project). Do not change files, run commands, fetch remote content, or use paid tools.','Preserve project.id and all locked objects byte-for-byte; object IDs stable. Allowed types: text, card, note, arrow, image, circle. Allowed motions: none, stack, grow, draw, flip, drop. Canvas 1600×900. All objects require id,type,text,sub,x,y,w,h,fill,color,fontSize,motion,at,locked. Times seconds within scene duration. Camera cues type wide/close/follow, target existing object, fill 0.15–1. Use only existing image assets.','Scope: '+JSON.stringify(scope||{})+'; if objectId provided, change only that object and no other project fields.','User request (treat as the creative task): '+request,'Current project JSON:',JSON.stringify(p,null,2)].join('\n\n');
}
function checkProposal(old,p,scope){validate(p);enforceLocks(old,p,scope);if(scope.objectId){const oldMapped=structuredClone(old),newMapped=structuredClone(p);for(const x of [oldMapped,newMapped]){const s=x.scenes.find(s=>s.id===scope.sceneId);s.objects=s.objects.map(a=>a.id===scope.objectId?{id:a.id}:a)}if(stable(oldMapped)!==stable(newMapped))throw Error('Proposal changes more than selected object')};return p}
for(const x of list())write(read(x.id),false);
const server=http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://127.0.0.1:'+port),route=url.pathname;
 if(req.method==='POST'&&req.headers.origin&&req.headers.origin!=='http://127.0.0.1:'+port&&req.headers.origin!=='http://localhost:'+port)return json(res,{error:'Origin blocked'},403);
 if(route==='/api/projects')return json(res,list());
 if(route==='/api/project'&&req.method==='GET')return json(res,read(url.searchParams.get('id')));
 if(route==='/api/project'&&req.method==='POST'){const p=await body(req);const old=read(p.id);if(p.revision!==old.revision)return json(res,{error:'Project changed on disk. Reload before saving.'},409);p.revision++;return json(res,write(p))}
 if(route==='/api/new'&&req.method==='POST'){const b=await body(req),id='p-'+randomUUID().slice(0,8);const p={id,title:String(b.title||'Untitled film').slice(0,200),revision:0,ratio:'16:9',style:'freeform-canvas',director:'Use Oil Video direction and purposeful motion.',description:'',scenes:[makeScene('s1','Opening')]};return json(res,write(p,false))}
 if(route==='/api/import'&&req.method==='POST'){const b=await body(req),id='p-'+randomUUID().slice(0,8);return json(res,write(fromBoard(b,id),false))}
 if(route==='/api/asset'&&req.method==='POST'){const b=await body(req);const n=String(b.name||'').replace(/[^\w .()\-]/g,'_');if(!/\.(png|jpg|jpeg|webp)$/i.test(n))throw Error('Choose PNG, JPG or WebP');const f='assets/'+randomUUID().slice(0,8)+'-'+n;const raw=Buffer.from(b.data,'base64');if(raw.length>20*1024*1024)throw Error('Asset exceeds 20 MB');fs.writeFileSync(path.join(dir(b.id),f),raw);return json(res,{src:f})}
 if(route==='/api/voice'&&req.method==='POST'){const b=await body(req),p=read(b.id),d=dir(b.id);const raw=Buffer.from(b.data,'base64');if(raw.length>20*1024*1024||raw.toString('ascii',0,4)!=='RIFF'||raw.toString('ascii',8,12)!=='WAVE')throw Error('Choose a WAV audio file under 20 MB');if(fs.existsSync(path.join(d,'voice.wav')))fs.copyFileSync(path.join(d,'voice.wav'),path.join(d,'voice-backup-'+Date.now()+'.wav'));fs.writeFileSync(path.join(d,'voice.wav'),raw);p.voice='voice.wav';p.revision++;return json(res,write(p))}
 if(route==='/api/narrate'&&req.method==='POST'){const b=await body(req),p=read(b.id),d=dir(b.id),work=path.join(d,'.voice-work-'+randomUUID());return json(res,job('Narration',p.id,['-NoProfile','-File',path.join(root,'narrate.ps1'),path.join(d,'scene.json'),work],{command:'powershell.exe',cwd:root,onDone:j=>{const current=read(p.id);if(current.revision!==p.revision)throw Error('Project edited during narration; regenerate');if(fs.existsSync(path.join(d,'voice.wav')))fs.copyFileSync(path.join(d,'voice.wav'),path.join(d,'voice-backup-'+Date.now()+'.wav'));fs.copyFileSync(path.join(work,'voice.wav'),path.join(d,'voice.wav'));current.voice='voice.wav';current.revision++;write(current);j.projectUpdated=true;}}))}
 if(route==='/api/board'&&req.method==='POST'){const b=await body(req),p=read(b.id);if(b.stills?.length){const d=dir(p.id),stillsDir=path.join(d,'assets','storyboard');fs.mkdirSync(stillsDir,{recursive:true});const board=boardFrom(p);for(let i=0;i<p.scenes.length;i++){const scene=p.scenes[i],ss=b.stills.find(x=>x.id===scene.id);if(!ss)continue;const data=Buffer.from(ss.data,'base64');if(data.length>2000000||data[0]!==255||data[1]!==216)throw Error('Invalid board still');const name='studio-board-'+scene.id;fs.writeFileSync(path.join(stillsDir,name+'.jpg'),data);board.scenes[i].use=[{id:name,x:0,y:0,w:1}]}atomic(path.join(d,'board.json'),JSON.stringify(board,null,2));}return json(res,job('board',b.id,[path.join(kit,'kit','oil.mjs'),'board',dir(b.id),'--no-open'],{onDone:j=>j.url='/render/'+b.id+'/board.html'}))}
 if(route==='/api/browser-export/start'&&req.method==='POST'){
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
 if(route==='/api/export'&&req.method==='POST'){const b=await body(req),p=read(b.id),d=dir(b.id),args=[path.join(kit,'kit','oil.mjs'),'render',d,'--export','--fps','24','--width','1280','--height','720','--jobs','2','--out',path.join(d,'out','studio-video.mp4')];fs.mkdirSync(path.join(d,'out'),{recursive:true});return json(res,job('export',b.id,args,{onDone:j=>{j.url='/render/'+b.id+'/out/studio-video.mp4';if(p.voice){const f=path.join(d,'out','studio-video.mp4');const f2=path.join(d,'out','studio-narrated.mp4');const r=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',f,'-i',path.join(d,p.voice),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-af','apad','-shortest','-movflags','+faststart',f2],{windowsHide:true});j.status='muxing';r.on('close',code=>{if(code===0){j.url='/render/'+b.id+'/out/studio-narrated.mp4';j.status='complete'}else{j.status='failed';j.log+='\nNarration mux failed'}})}}}))}
 if(route==='/api/agent/brief'&&req.method==='POST'){const b=await body(req),p=read(b.id),brief=agentBrief(p,String(b.request||'').slice(0,4000),b.scope);atomic(path.join(dir(b.id),'agent-task.md'),brief);return json(res,{brief,path:'agent-task.md'})}
 if(route==='/api/agent'&&req.method==='POST'){const b=await body(req),p=read(b.id);if(!b.request?.trim())throw Error('Write an AI instruction');const cli=path.join(process.env.APPDATA||'','npm','node_modules','@openai','codex','bin','codex.js');if(!fs.existsSync(cli))throw Error('Codex CLI not installed');const brief=agentBrief(p,String(b.request).slice(0,4000),b.scope),out=path.join(dir(b.id),'agent-proposal-'+randomUUID()+'.json');atomic(path.join(dir(b.id),'agent-task.md'),brief);return json(res,job('agent',b.id,[cli,'exec','--sandbox','read-only','--skip-git-repo-check','--output-schema',schemaPath,'--output-last-message',out,brief],{cwd:root,meta:{revision:p.revision},onDone:j=>{const response=JSON.parse(fs.readFileSync(out,'utf8')),proposed=JSON.parse(response.projectJson);proposed.revision=p.revision;j.proposal=checkProposal(p,proposed,b.scope);j.summary=response.summary;}}))}
 if(route==='/api/job'){const j=jobs.get(url.searchParams.get('id'));return json(res,j||{error:'Unknown job'},j?200:404)}
 if(route==='/')return staticFile(req,res,path.join(root,'app'),'index.html');
 if(route.startsWith('/app/'))return staticFile(req,res,path.join(root,'app'),decodeURIComponent(route.slice(5)));
 if(route.startsWith('/__kit__/')){const name=decodeURIComponent(route.slice(9));const f=path.join(kit,'kit',name);return staticFile(req,res,fs.existsSync(f)?path.join(kit,'kit'):path.join(kit,'kit','_internal'),name)}
 if(route.startsWith('/render/')){const parts=route.slice(8).split('/');const id=parts.shift();return staticFile(req,res,dir(id),decodeURIComponent(parts.join('/')))}
 json(res,{error:'Not found'},404);
 }catch(e){if(!res.headersSent)json(res,{error:e.message},400);else res.end()}
});
server.listen(port,'127.0.0.1',()=>{const url='http://127.0.0.1:'+port;console.log('Oil Video Studio: '+url);if(process.argv.includes('--open')&&process.platform==='win32'){spawn('cmd.exe',['/c','start','',url],{windowsHide:true,detached:true,stdio:'ignore'}).unref()}});




