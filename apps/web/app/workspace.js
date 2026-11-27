'use client';
import React,{useEffect,useState} from 'react';
import { QueryClient,QueryClientProvider,useQuery,useQueryClient } from '@tanstack/react-query';
import { Activity,ArrowLeft,ArrowRight,BookOpen,CheckCircle2,ChevronRight,ExternalLink,GitPullRequest,Inbox,LayoutList,LogOut,Pause,Play,Plus,Settings2,ShieldCheck,Square } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
const views=[['work','Work',LayoutList],['decisions','Needs you',Inbox],['routines','Routines',Settings2]];
async function api(path,body) {
 const res=await fetch(path,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await res.json();
 if(!res.ok)throw Error(data.error?.message??data.message??data.error??'Request failed');
 return data;
}
function Mark(){return <span className="mark" aria-hidden="true"><i/><i/><i/></span>;}
function Login(){
 const [create,setCreate]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();setBusy(true);setError('');
  const input=Object.fromEntries(new FormData(e.currentTarget));
  try{await api('/api/auth/'+(create?'sign-up':'sign-in')+'/email',input);location.reload();}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <main className="login"><section><div className="brand"><Mark/>Hikiuke</div><h1>{create?'Create your workspace':'Welcome back'}</h1><p>Your agent keeps working while you’re away.</p><form onSubmit={submit}>
 {create&&<label>Name<input name="name" required autoComplete="name"/></label>}
 <label>Email<input name="email" type="email" required autoComplete="email"/></label><label>Password<input name="password" type="password" minLength={create?12:1} required autoComplete={create?'new-password':'current-password'}/></label>
 {error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?'Please wait…':create?'Create account':'Sign in'}<ArrowRight size={16}/></button></form><button className="link" onClick={()=>{setCreate(!create);setError('');}}>{create?'Have an account? Sign in':'New here? Create an account'}</button></section></main>;
}
function Badge({value}){return <span className={'badge '+value}>{value.replaceAll('_',' ')}</span>;}
function Board({initial}){
 const qc=useQueryClient();
 const [view,setView]=useState('work'),[id,setId]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[chosen,setChosen]=useState(''),[ask,setAsk]=useState(true);
 const {data, error:loadError}=useQuery({queryKey:['work',initial.user.email],queryFn:()=>api('/api/work'),initialData:initial,refetchInterval:4000});
 const connection=data.links.find(l=>l.active);
 const {data:repos=[],error:repoError}=useQuery({queryKey:['repos',connection?.installation_id],queryFn:()=>api('/api/github/repos?installation='+connection.installation_id),enabled:view==='routines'&&Boolean(connection),staleTime:30000});
 const {data:detail,error:detailError}=useQuery({queryKey:['run',id],queryFn:()=>api('/api/runs/'+id),enabled:!!id,refetchInterval:3000});
 function readLocation(){const u=new URL(location.href);setView(views.some(x=>x[0]===u.searchParams.get('view'))?u.searchParams.get('view'):'work');setId(u.searchParams.get('run'));setError('');}
 useEffect(()=>{readLocation();window.addEventListener('popstate',readLocation);return()=>window.removeEventListener('popstate',readLocation);},[]);
 function navigate(v,run){const u=new URL(location.href);u.search='';u.searchParams.set('view',v);if(run)u.searchParams.set('run',run);history.pushState(null,'',u);readLocation();}
 async function act(fn){setBusy(true);setError('');try{await fn();await qc.invalidateQueries();}catch(e){setError(e.message);await qc.invalidateQueries();}finally{setBusy(false);}}
 const inbox=view==='decisions',rows=inbox?data.decisions:data.runs;
 return <div className="shell"><aside><div className="brand"><Mark/>Hikiuke</div><nav>{views.map(([key,label,Icon])=><button aria-current={view===key?'page':undefined} key={key} onClick={()=>navigate(key,null)}><Icon size={17}/>{label}{key==='decisions'&&data.decisions.length>0&&<b>{data.decisions.length}</b>}</button>)}</nav><footer><span className="avatar">{data.user.name.slice(0,1)}</span><span>{data.user.name}</span><button aria-label="Sign out" onClick={()=>act(async()=>{await api('/api/auth/sign-out',{});location.href='/';})}><LogOut size={16}/></button></footer></aside>
 <main className="content"><div className="context"><span>Workspace</span><ChevronRight size={13}/>{views.find(v=>v[0]===view)?.[1]}</div>
 {detail&&id?<><button className="link" onClick={()=>navigate(view,null)}><ArrowLeft size={16}/> Back</button><h1>{detail.title}</h1><div className="meta"><Badge value={detail.status}/><span>{detail.repo} #{detail.pr}</span><code>{detail.sha.slice(0,9)}</code></div>
 {detail.proposed&&<section className="card"><h2>Review for GitHub</h2><pre>{detail.proposed.split('<!--')[0]}</pre></section>}
 {detail.status==='waiting'&&<div className="actions"><Dialog.Root><Dialog.Trigger asChild><button className="primary">Review decision</button></Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="overlay"/><Dialog.Content className="dialog"><Dialog.Title>Post this review?</Dialog.Title><Dialog.Description>{detail.repo} · PR #{detail.pr} · {detail.sha.slice(0,9)}</Dialog.Description><pre>{detail.proposed}</pre><div className="actions"><Dialog.Close asChild><button>Back</button></Dialog.Close><Dialog.Close asChild><button disabled={busy} className="primary" onClick={()=>act(()=>api('/api/runs/'+id+'/approve',{sha:detail.sha,version:detail.version}))}>Approve and post</button></Dialog.Close></div></Dialog.Content></Dialog.Portal></Dialog.Root><button disabled={busy} onClick={()=>act(()=>api('/api/runs/'+id+'/deny',{sha:detail.sha,version:detail.version}))}>Decline</button></div>}
 {['queued','running','waiting'].includes(detail.status)&&<button disabled={busy} onClick={()=>act(()=>api('/api/runs/'+id+'/stop',{}))}><Square size={14}/> Stop run</button>}
 {detail.result_url&&<a href={detail.result_url} target="_blank" rel="noreferrer">Open review on GitHub <ExternalLink size={14}/></a>}
 <section className="card"><h2>Activity</h2>{detail.events.map(e=><div className="event" key={e.id}><time>{new Date(e.at).toLocaleTimeString()}</time>{e.message}</div>)}</section></>:id?<section className="card">{detailError?'This run is unavailable.':'Loading run…'} <button onClick={()=>navigate(view,null)}>Back to workspace</button></section>:
 view==='routines'?<><h1>Routines</h1><p>Choose what your agent looks after and when it needs you.</p><section className="card"><div className="sectionIcon"><GitPullRequest/></div><h2>Review incoming pull requests</h2><p>Read the changed files, check the test result and post a review on the exact commit.</p>
 {connection?<><label>GitHub account<strong>{connection.account}</strong></label><label>Repository<select value={chosen} onChange={e=>setChosen(e.target.value)}><option value="">Select a repository</option>{repos.map(r=><option value={r.id} key={r.id}>{r.name}</option>)}</select></label>{repoError&&<p role="alert">{repoError.message}</p>}<label className="check"><input type="checkbox" checked={ask} onChange={e=>setAsk(e.target.checked)}/>Ask before posting</label><button className="primary" disabled={busy||!chosen} onClick={()=>act(()=>api('/api/routines',{installation:String(connection.installation_id),repoId:chosen,ask}))}>Enable routine</button></>:data.githubReady?<a className="button primary" href="/api/github/start">Connect GitHub <ArrowRight size={14}/></a>:<p className="notice">The service operator is setting up the GitHub App. You can return here to connect your account.</p>}</section>
 {data.routines.map(r=><div className="row" key={r.id}><span>{r.repo}</span><Badge value={r.enabled?'enabled':'paused'}/><button disabled={busy} onClick={()=>act(()=>api('/api/routines/'+r.id,{enabled:!r.enabled}))}>{r.enabled?'Pause':'Resume'}</button></div>)}</>:
 <><div className="heading"><div><h1>{inbox?'Needs you':'Work'}</h1><p>{inbox?'Review the decisions waiting for your permission.':'Follow what your agent is doing for you.'}</p></div>{!inbox&&<button className="primary" onClick={()=>navigate('routines',null)}><Plus size={16}/> Enable a routine</button>}</div>
 {!inbox&&<div className="stats">{[[Activity,'In progress',data.runs.filter(r=>['queued','running','posting'].includes(r.status)).length],[ShieldCheck,'Needs you',data.decisions.length],[CheckCircle2,'Completed',data.runs.filter(r=>r.status==='completed').length]].map(([Icon,label,count])=><div key={label}><Icon size={18}/><span>{label}</span><strong>{count}</strong></div>)}</div>}
 <section className="list"><h2>{inbox?'Decisions':'Recent runs'}</h2>{rows.length===0?<div className="empty">{inbox?<ShieldCheck size={28}/>:<Inbox size={28}/>}<h3>{inbox?'You’re all caught up':'Your workspace is ready'}</h3><p>{inbox?'Your agent will bring decisions here.':'Enable a routine to see its first run here.'}</p></div>:rows.map(r=><button className="row" key={r.id} onClick={()=>navigate(view,r.id)}><GitPullRequest size={17}/><span><strong>{r.title}</strong>{r.repo&&<small>{r.repo} · #{r.pr}</small>}</span><Badge value={r.status??'waiting'}/><ChevronRight size={16}/></button>)}</section></>}
 {(error||loadError)&&<p role="alert">{error||loadError.message}</p>}</main></div>;
}
export default function Workspace({initial}){const [client]=useState(()=>new QueryClient());return initial?<QueryClientProvider client={client}><Board initial={initial}/></QueryClientProvider>:<Login/>;}
