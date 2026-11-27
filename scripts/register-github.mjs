import http from 'node:http';
import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {URL} from 'node:url';
const origin = new URL(process.env.PUBLIC_APP_URL || process.env.BETTER_AUTH_URL).origin;
const file = new URL('../.env', import.meta.url);
const port = Number(process.env.REGISTRATION_PORT || 3271);
const local = 'http://127.0.0.1:'+port;
const nonce = randomBytes(32).toString('hex');
const manifest = {
 name:'Hikiuke Personal Agent',url:origin,public:true,description:'Reviews pull requests for people who enable the routine.',
 hook_attributes:{url:origin+'/api/github/webhook',active:true},
 callback_urls:[origin+'/api/github/return'],setup_url:origin+'/api/github/return',setup_on_update:true,
 redirect_url:local+'/complete',default_permissions:{contents:'read',pull_requests:'write',checks:'read',metadata:'read'},
 default_events:['pull_request']
};
if((await fs.readFile(file,'utf8')).match(/^GITHUB_APP_ID=\d+/m))throw Error('This workspace already has a GitHub App registration');
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,local);
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 if(req.headers.host!==new URL(local).host){res.writeHead(403).end();return;}
 if(url.pathname==='/register' && url.searchParams.get('key')===nonce){
   const action='https://github.com/settings/apps/new?state='+nonce;
   const encoded=JSON.stringify(manifest).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
   res.setHeader('content-type','text/html; charset=utf-8');
   res.end('<title>Register Hikiuke</title><h1>Register Hikiuke with GitHub</h1><p>Review the repository permissions on GitHub. Credentials will return to this computer.</p><form method="post" action="'+action+'"><input type="hidden" name="manifest" value="'+encoded+'"><button>Continue to GitHub</button></form>');return;
 }
 if(url.pathname!=='/complete'||url.searchParams.get('state')!==nonce||!url.searchParams.get('code')){res.writeHead(404).end();return;}
 try{
   const response=await fetch('https://api.github.com/app-manifests/'+encodeURIComponent(url.searchParams.get('code'))+'/conversions',{method:'POST',headers:{accept:'application/vnd.github+json'}});
   if(!response.ok)throw Error('GitHub declined the registration exchange');
   const data=await response.json();
   const config={GITHUB_APP_SLUG:data.slug,GITHUB_APP_ID:data.id,GITHUB_APP_PRIVATE_KEY:data.pem?.replaceAll('\n','\\n'),GITHUB_CLIENT_ID:data.client_id,GITHUB_CLIENT_SECRET:data.client_secret,GITHUB_WEBHOOK_SECRET:data.webhook_secret};
   if(Object.values(config).some(v=>!v))throw Error('Incomplete registration response');
   const old=(await fs.readFile(file,'utf8')).split('\n').filter(line=>!Object.keys(config).includes(line.split('=')[0]));
   const temp=new URL('../.env.github-'+randomBytes(8).toString('hex'),import.meta.url);
   await fs.writeFile(temp,[...old,...Object.entries(config).map(([k,v])=>k+'="'+v+'"')].join('\n')+'\n',{mode:0o600,flag:'wx'});
   await fs.rename(temp,file);
   res.end('GitHub App registered. Return to Hikiuke.');server.close();
 }catch{res.writeHead(502).end('Registration exchange failed. Restart registration to try again.');}
});
server.listen(port,'127.0.0.1',()=>console.log(local+'/register?key='+nonce));
