import {composeReview} from './review-body.mjs';
export async function inspectPull(gh,coords,sha,checkName) {
  const pr=(await gh.rest.pulls.get(coords)).data;
  if(pr.state!=='open'||pr.head.sha!==sha)return {kind:'superseded'};
  const files=await gh.paginate(gh.rest.pulls.listFiles,{...coords,per_page:100});
  if(files.length!==pr.changed_files) throw new Error('GitHub returned an incomplete file list');
  const {owner,repo}=coords;
  const checks=await gh.paginate(gh.rest.checks.listForRef,{owner,repo,ref:sha,filter:'latest',per_page:100});
  const result=checks.find(c=>c.app?.slug==='github-actions' && c.name===checkName && c.head_sha===sha);
  if(!result || result.status!=='completed')return {kind:'pending'};
  return {kind:'ready',body:composeReview({sha,files,checkName,conclusion:result.conclusion,url:result.html_url}),checkUrl:result.html_url};
}
export async function findReview(gh,coords,sha,bot) {
  const reviews=await gh.paginate(gh.rest.pulls.listReviews,{...coords,per_page:100});
  return reviews.find(r=>r.user?.login===bot && r.commit_id===sha && r.body?.includes('<!-- hikiuke-review:'+sha+' -->'));
}
