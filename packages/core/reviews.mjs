import {createHash} from 'node:crypto';
import {pool,transaction,enqueue,REVIEW_QUEUE,PUSH_QUEUE} from './db.mjs';
export const decisionVersion = text => text ? createHash('sha256').update(text).digest('hex') : null;
export async function event(client,id,message) {
  await client.query('INSERT INTO run_events(run_id,message) VALUES($1,$2)',[id,message]);
}
export async function receivePullRequest(payload) {
  if (!['opened','reopened','synchronize','ready_for_review'].includes(payload.action) || payload.pull_request?.draft) return;
  const {pull_request:pr,installation,repository}=payload;
  if (!installation?.id || !repository?.id || !Number.isInteger(pr?.number) || !/^[a-f0-9]{40}$/.test(pr.head?.sha)) return;
  return transaction(async client=>{
    const {rows:[routine]}=await client.query('SELECT r.* FROM routines r JOIN github_links l USING(installation_id) WHERE r.repo_id=$1 AND r.installation_id=$2 AND r.enabled AND l.active AND l.owner_id=r.owner_id FOR UPDATE OF r',[repository.id,installation.id]);
    if (!routine) return;
    const {rows:[run]}=await client.query('INSERT INTO runs(owner_id,routine_id,pr,sha,title,ask) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id',[routine.owner_id,routine.id,pr.number,pr.head.sha,String(pr.title).slice(0,280),routine.ask]);
    if (!run) return;
    await event(client,run.id,'GitHub delivered the pull request');
    await enqueue(client,REVIEW_QUEUE,{id:run.id});
    return run.id;
  });
}
export async function work(owner,{before,limit=30}={}) {
  const {rows:runs}=await pool.query('SELECT u.id,u.title,u.status,u.sha,u.pr,u.updated_at,u.created_at,r.repo FROM runs u JOIN routines r ON r.id=u.routine_id WHERE u.owner_id=$1 AND ($2::timestamptz IS NULL OR u.created_at<$2) ORDER BY u.created_at DESC,u.id DESC LIMIT $3',[owner,before??null,limit]);
  const {rows:routines}=await pool.query('SELECT r.id,r.repo,r.enabled,r.ask,l.active FROM routines r JOIN github_links l USING(installation_id) WHERE r.owner_id=$1 ORDER BY r.repo',[owner]);
  const {rows:links}=await pool.query('SELECT installation_id,account,active FROM github_links WHERE owner_id=$1 ORDER BY account',[owner]);
  const {rows:decisions}=await pool.query("SELECT id,title,updated_at FROM runs WHERE owner_id=$1 AND status='waiting' ORDER BY updated_at DESC LIMIT 100",[owner]);
  return {runs,routines,links,decisions};
}
export async function runDetail(owner,id) {
  const {rows:[run]}=await pool.query('SELECT u.*,r.repo FROM runs u JOIN routines r ON u.routine_id=r.id WHERE u.owner_id=$1 AND u.id=$2',[owner,id]);
  if(!run) return null;
  const {rows:events}=await pool.query('SELECT id,message,at FROM run_events WHERE run_id=$1 ORDER BY id LIMIT 500',[id]);
  return {...run,version:decisionVersion(run.proposed),events};
}
export async function decide(owner,id,action,sha,version) {
  return transaction(async client=>{
    const {rows:[run]}=await client.query('SELECT * FROM runs WHERE owner_id=$1 AND id=$2 FOR UPDATE',[owner,id]);
    if(!run) return 404;
    const canStop=['queued','running','waiting'].includes(run.status);
    if (action==='stop' && !canStop || action!=='stop' && (run.status!=='waiting' || run.sha!==sha || !version || version!==decisionVersion(run.proposed))) return 409;
    const status=action==='approve'?'queued':action==='deny'?'declined':run.status==='running'?'stopping':'stopped';
    await client.query('UPDATE runs SET status=$2,updated_at=now() WHERE id=$1',[id,status]);
    await event(client,id,action==='approve'?'Owner approved the exact review':action==='deny'?'Owner declined the review':'Owner requested Stop');
    if(action==='approve') await enqueue(client,REVIEW_QUEUE,{id});
    return 200;
  });
}
export async function transition(id,from,to,message,body=null,url=null) {
  return transaction(async client=>{
    const result=await client.query('UPDATE runs SET status=$3,detail=$4,proposed=coalesce($5,proposed),result_url=coalesce($6,result_url),updated_at=now() WHERE id=$1 AND status=ANY($2::text[]) RETURNING id',[id,from,to,message,body,url]);
    if(!result.rowCount) return false;
    await event(client,id,message);
    if(to==='waiting') await enqueue(client,PUSH_QUEUE,{id});
    return true;
  });
}
