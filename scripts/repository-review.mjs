// Runs from the trusted default branch in the workflow_run review job.
import {readFile} from 'node:fs/promises';
import {composeReview} from '../packages/core/review-body.mjs';
const event=JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH,'utf8'));
const execution=event.workflow_run;
const repository=process.env.GITHUB_REPOSITORY;
if(!execution || execution.event!=='pull_request' || execution.head_repository?.full_name!==repository || execution.path!=='.github/workflows/tests.yml')throw new Error('Unexpected test workflow');
const prefix='https://api.github.com/repos/'+repository;
async function api(path,method='GET',payload){
 const response=await fetch(prefix+path,{method,headers:{accept:'application/vnd.github+json',authorization:'Bearer '+process.env.GITHUB_TOKEN},body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error(method+' '+path.split('?')[0]+' returned '+response.status);
 return response.json();
}
async function list(path){
 const result=[];
 for(let page=1;page<=30;page++){
   const rows=await api(path+(path.includes('?')?'&':'?')+'per_page=100&page='+page);
   result.push(...rows);if(rows.length<100)return result;
 } return result;
}
const sha=execution.head_sha;
const candidates=await list('/commits/'+sha+'/pulls');
for(const pr of candidates.filter(p=>p.head.sha===sha && p.base.repo.full_name===repository && p.state==='open' && !p.draft)){
 const path='/pulls/'+pr.number;
 const files=await list(path+'/files');
 if(files.length!==pr.changed_files && pr.changed_files!==undefined)throw Error('Incomplete diff');
 const body=composeReview({sha,files,checkName:execution.name,conclusion:execution.conclusion,url:execution.html_url});
 const reviews=await list(path+'/reviews');
 if(reviews.some(r=>r.user.login==='github-actions[bot]' && r.commit_id===sha && r.body?.includes('<!-- hikiuke-review:'+sha+' -->')))continue;
 const current=await api(path);
 if(current.head.sha!==sha || current.state!=='open')continue;
 const result=await api(path+'/reviews','POST',{commit_id:sha,event:'COMMENT',body});
 const receipt=await api(path+'/reviews/'+result.id);
 if(receipt.commit_id!==sha || receipt.body!==body)throw Error('Review receipt mismatch');
 console.log('Verified review:',receipt.html_url);
}
