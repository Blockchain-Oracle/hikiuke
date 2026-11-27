import {randomBytes} from 'node:crypto';
import {z} from 'zod';
import {auth} from '../../../../../packages/core/auth.mjs';
import {pool,transaction} from '../../../../../packages/core/db.mjs';
import {configured,verifySignature,verifyUserInstallation,installedRepos} from '../../../../../packages/core/github.mjs';
import {work,runDetail,decide,receivePullRequest} from '../../../../../packages/core/reviews.mjs';

export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}});
const home=(path)=>new URL(path,process.env.BETTER_AUTH_URL);
const idSchema=z.uuid();
const boolean=z.boolean();
function checkedRedirect(path){return Response.redirect(home(path),303);}
async function handler(req,{params}){
 const path=(await params).path.join('/');
 const url=new URL(req.url);
 const post=req.method==='POST';
 if(path==='health' && !post){await pool.query('SELECT 1');return reply({ready:true});}
 if(path==='github/webhook' && post){
   // Reject oversized bodies while streaming, including chunked requests.
   const reader=req.body?.getReader();if(!reader)return reply({error:'Missing body'},400);
   const chunks=[];let bytes=0;
   for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2*1024*1024){await reader.cancel();return reply({error:'Body too large'},413);}chunks.push(value);}
   const body=Buffer.concat(chunks);
   if(!verifySignature(body,req.headers.get('x-hub-signature-256')))return reply({error:'Invalid event'},401);
   const data=JSON.parse(body.toString());
   const type=req.headers.get('x-github-event');
   if(type==='pull_request')await receivePullRequest(data);
   if(type==='installation' && ['deleted','suspend'].includes(data.action))await pool.query('UPDATE github_links SET active=false WHERE installation_id=$1',[data.installation.id]);
   return reply({received:true},202);
 }
 const session=await auth.api.getSession({headers:req.headers});
 if(!session)return reply({error:'Sign in to continue'},401);
 const owner=session.user.id;
 if(post && req.headers.get('origin') && req.headers.get('origin')!==home('/').origin)return reply({error:'Invalid origin'},403);
 if(!post && path==='work'){
   const cursor=url.searchParams.get('before');if(cursor&&!Number.isFinite(Date.parse(cursor)))return reply({error:'Invalid cursor'},400);
   return reply({...await work(owner,{before:cursor}),user:{name:session.user.name,email:session.user.email},githubReady:configured()});
 }
 if(!post && path==='github/start'){
   if(!configured())return reply({error:'GitHub App registration is pending'},503);
   const state=randomBytes(32).toString('hex');
   await pool.query("INSERT INTO install_nonces(state,owner_id,expires_at) VALUES($1,$2,now()+interval '15 min')",[state,owner]);
   const target=new URL('https://github.com/apps/'+encodeURIComponent(process.env.GITHUB_APP_SLUG)+'/installations/new');
   target.searchParams.set('state',state);
   return Response.redirect(target,303);
 }
 if(!post && path==='github/return'){
   const state=url.searchParams.get('state'),code=url.searchParams.get('code'),installation=url.searchParams.get('installation_id');
   if(!/^[0-9a-f]{64}$/.test(state??''))return reply({error:'Restart the connection from your workspace'},400);
   const {rows:[nonce]}=await pool.query('SELECT * FROM install_nonces WHERE state=$1 AND owner_id=$2 AND expires_at>now()',[state,owner]);
   if(!nonce)return reply({error:'Connection session expired'},400);
   if(installation && !/^\d{1,19}$/.test(installation))return reply({error:'Invalid installation'},400);
   if(!code && installation){
     await pool.query('UPDATE install_nonces SET installation_id=$2 WHERE state=$1',[state,installation]);
     const authorize=new URL('https://github.com/login/oauth/authorize');
     for(const [k,v] of Object.entries({client_id:process.env.GITHUB_CLIENT_ID,state,redirect_uri:home('/api/github/return').href}))authorize.searchParams.set(k,v);
     return Response.redirect(authorize,303);
   }
   const install=nonce.installation_id??installation;
   if(!code||!install)return reply({error:'Incomplete GitHub authorization'},400);
   const account=await verifyUserInstallation(code,install);
   const linked=await transaction(async client=>{
     const consumed=await client.query('DELETE FROM install_nonces WHERE state=$1 AND owner_id=$2 AND expires_at>now()',[state,owner]);
     if(!consumed.rowCount)return false;
     const result=await client.query('INSERT INTO github_links(installation_id,owner_id,account) VALUES($1,$2,$3) ON CONFLICT(installation_id) DO UPDATE SET active=true,account=excluded.account WHERE github_links.owner_id=excluded.owner_id RETURNING owner_id',[install,owner,account]);
     return Boolean(result.rowCount);
   });
   return linked?checkedRedirect('/?view=routines'):reply({error:'This installation is already linked or expired'},409);
 }
 if(!post && path==='github/repos'){
   const install=url.searchParams.get('installation');
   const {rows:[link]}=await pool.query('SELECT installation_id FROM github_links WHERE owner_id=$1 AND installation_id=$2 AND active',[owner,install]);
   return link?reply(await installedRepos(link.installation_id)):reply({error:'Connection unavailable'},404);
 }
 if(post && path==='routines'){
   const input=z.object({installation:z.string().regex(/^\d+$/),repoId:z.string().regex(/^\d+$/),ask:boolean}).parse(await req.json());
   const {rows:[link]}=await pool.query('SELECT installation_id FROM github_links WHERE owner_id=$1 AND installation_id=$2 AND active',[owner,input.installation]);
   if(!link)return reply({error:'Connection unavailable'},404);
   const repo=(await installedRepos(link.installation_id)).find(item=>item.id===input.repoId);
   if(!repo)return reply({error:'Repository is outside this installation'},403);
   await pool.query('INSERT INTO routines(owner_id,installation_id,repo_id,repo,ask) VALUES($1,$2,$3,$4,$5) ON CONFLICT(installation_id,repo_id) DO UPDATE SET enabled=true,ask=excluded.ask WHERE routines.owner_id=excluded.owner_id',[owner,input.installation,repo.id,repo.name,input.ask]);
   return reply({saved:true});
 }
 if(post && path.startsWith('routines/')){
   const id=idSchema.parse(path.slice(9));
   const {enabled}=z.object({enabled:boolean}).parse(await req.json());
   const changed=await pool.query('UPDATE routines SET enabled=$3 WHERE owner_id=$1 AND id=$2 RETURNING id',[owner,id,enabled]);
   return reply({saved:Boolean(changed.rowCount)},changed.rowCount?200:404);
 }
 if(path.startsWith('runs/')){
   const [,raw,action]=path.split('/');const id=idSchema.parse(raw);
   if(!post && !action){const r=await runDetail(owner,id);return r?reply(r):reply({error:'Run unavailable'},404);}
   if(post && ['stop','deny','approve'].includes(action)){
     const {sha,version}=z.object({sha:z.string().optional(),version:z.string().nullable().optional()}).parse(await req.json());
     const status=await decide(owner,id,action,sha,version);
     return reply(status===200?{saved:true}:{error:status===409?'This run has changed':'Run unavailable'},status);
   }
 }
 if(post && path==='devices'){
   const {token}=z.object({token:z.string().regex(/^(Expo(nent)?PushToken)\[[\w-]+\]$/)}).parse(await req.json());
   await pool.query('INSERT INTO devices(token,owner_id,session_id) VALUES($1,$2,$3) ON CONFLICT(token) DO UPDATE SET owner_id=excluded.owner_id,session_id=excluded.session_id',[token,owner,session.session.id]);
   return reply({registered:true});
 }
 return reply({error:'Unknown endpoint'},404);
}
async function safe(req,ctx){try{return await handler(req,ctx);}catch(error){if(error instanceof z.ZodError||error instanceof SyntaxError)return reply({error:'Check the submitted values'},400);console.error('API request failed',error.name,error.status??'');return reply({error:'Request failed. Check the connection and try again.'},502);}}
export {safe as GET,safe as POST};
