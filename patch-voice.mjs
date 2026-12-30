import fs from 'node:fs';
const f=new URL('./server.mjs',import.meta.url);let s=fs.readFileSync(f,'utf8');
s=s.replace("const child=spawn(process.execPath,args,","const child=spawn(opts.command??process.execPath,args,");
const anchor=" if(route==='/api/board'&&req.method==='POST')";
const extra=` if(route==='/api/voice'&&req.method==='POST'){const b=await body(req),p=read(b.id),d=dir(b.id);const raw=Buffer.from(b.data,'base64');if(raw.length>20*1024*1024||raw.toString('ascii',0,4)!=='RIFF'||raw.toString('ascii',8,12)!=='WAVE')throw Error('Choose a WAV audio file under 20 MB');if(fs.existsSync(path.join(d,'voice.wav')))fs.copyFileSync(path.join(d,'voice.wav'),path.join(d,'voice-backup-'+Date.now()+'.wav'));fs.writeFileSync(path.join(d,'voice.wav'),raw);p.voice='voice.wav';p.revision++;return json(res,write(p))}
 if(route==='/api/narrate'&&req.method==='POST'){const b=await body(req),p=read(b.id),d=dir(b.id),work=path.join(d,'.voice-work-'+randomUUID());return json(res,job('Narration',p.id,['-NoProfile','-File',path.join(root,'narrate.ps1'),path.join(d,'scene.json'),work],{command:'powershell.exe',cwd:root,onDone:j=>{const current=read(p.id);if(current.revision!==p.revision)throw Error('Project edited during narration; regenerate');if(fs.existsSync(path.join(d,'voice.wav')))fs.copyFileSync(path.join(d,'voice.wav'),path.join(d,'voice-backup-'+Date.now()+'.wav'));fs.copyFileSync(path.join(work,'voice.wav'),path.join(d,'voice.wav'));current.voice='voice.wav';current.revision++;write(current);j.projectUpdated=true;}}))}
`;
s=s.replace(anchor,extra+anchor);fs.writeFileSync(f,s);
