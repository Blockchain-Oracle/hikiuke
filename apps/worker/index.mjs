import {queue,pool,REVIEW_QUEUE,PUSH_QUEUE,enqueue,transaction} from '../../packages/core/db.mjs';
import {transition} from '../../packages/core/reviews.mjs';
import {app} from '../../packages/core/github.mjs';
import {findReview,inspectPull} from '../../packages/core/checks.mjs';
const boss=await queue();
const WAIT_SECONDS=12;
const MAX_WAIT_MS=30*60*1000;
async function review(id) {
  const {rows:[run]}=await pool.query('SELECT u.*,r.installation_id,r.repo,r.enabled,l.active FROM runs u JOIN routines r ON u.routine_id=r.id JOIN github_links l USING(installation_id) WHERE u.id=$1',[id]);
  if(!run)return;
  if(run.status==='stopping')return transition(id,['stopping'],'stopped','Worker stopped before the next action');
  if(!['queued','running','posting'].includes(run.status))return;
  if(!run.active||!run.enabled)return transition(id,[run.status],'failed','Reconnect the repository or enable its routine');
  const gh=await app().getInstallationOctokit(Number(run.installation_id));
  const [owner,repo]=run.repo.split('/');
  const coords={owner,repo,pull_number:run.pr};
  const bot=process.env.GITHUB_APP_SLUG+'[bot]';
  if(run.status==='posting') {
    const existing=await findReview(gh,coords,run.sha,bot);
    return transition(id,['posting'],existing?'completed':'uncertain',existing?'Recovered review at GitHub':'GitHub has not confirmed the review. Inspect the PR before retrying.',null,existing?.html_url);
  }
  if(run.status==='queued' && !await transition(id,['queued'],'running','Checking the current pull request'))return;
  const inspected=await inspectPull(gh,coords,run.sha,process.env.GITHUB_TEST_CHECK??'Agentware tests');
  if(inspected.kind==='superseded')return transition(id,['running'],'superseded','The PR has changed or closed');
  if(inspected.kind==='pending'){
    if(Date.now()-Number(new Date(run.created_at))>MAX_WAIT_MS)return transition(id,['running'],'failed','The configured GitHub test check did not finish in time');
    return transaction(client=>enqueue(client,REVIEW_QUEUE,{id},{startAfter:WAIT_SECONDS}));
  }
  if(run.ask && run.proposed!==inspected.body)return transition(id,['running'],'waiting','Review ready for the owner',inspected.body);
  if(!await transition(id,['running'],'posting','Submitting the reviewed commit',inspected.body))return;
  const current=(await gh.rest.pulls.get(coords)).data;
  if(current.head.sha!==run.sha || current.state!=='open')return transition(id,['posting'],'superseded','The PR changed before submission');
  const existing=await findReview(gh,coords,run.sha,bot);
  if(!existing)await gh.rest.pulls.createReview({...coords,commit_id:run.sha,event:'COMMENT',body:inspected.body});
  const receipt=existing??await findReview(gh,coords,run.sha,bot);
  await transition(id,['posting'],receipt?'completed':'uncertain',receipt?'Verified the posted review on GitHub':'Waiting for GitHub confirmation',null,receipt?.html_url);
}
await boss.work(REVIEW_QUEUE,{includeMetadata:true},async ([job])=>{
  try {await review(job.data.id);}
  catch(error){
    if(job.retryCount>=job.retryLimit) {
      await transition(job.data.id,['running','queued'],'failed','GitHub review failed. Check installation access and test configuration.');
      await transition(job.data.id,['posting'],'uncertain','Check GitHub for the submitted review');
    }
    throw error;
  } finally {await transition(job.data.id,['stopping'],'stopped','Worker stopped before the next action');}
});
await boss.work(PUSH_QUEUE,async ([job])=>{
  const {rows:devices}=await pool.query("SELECT d.token FROM runs r JOIN devices d ON r.owner_id=d.owner_id JOIN session s ON s.id=d.session_id AND s.\"expiresAt\">now() WHERE r.id=$1 AND r.status='waiting'",[job.data.id]);
  for(const {token} of devices){
    const response=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({to:token,title:'Hikiuke',body:'Your agent needs a decision.',data:{runId:job.data.id},channelId:'decisions'}),signal:AbortSignal.timeout(15000)});
    const payload=await response.json();
    const ticket=Array.isArray(payload.data)?payload.data[0]:payload.data;
    if(ticket?.details?.error==='DeviceNotRegistered')await pool.query('DELETE FROM devices WHERE token=$1',[token]);
    else if(!response.ok || ticket?.status!=='ok')throw new Error('Expo did not accept the notification');
  }
});
console.log('Review and notification workers ready');
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,async()=>{await boss.stop();await pool.end();process.exit(0);});
