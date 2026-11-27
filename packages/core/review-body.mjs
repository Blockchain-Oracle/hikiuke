// Shared by the hosted worker and the repository-installed GitHub Actions runner.
export function composeReview({sha,files,checkName,conclusion,url}) {
  const added=files.reduce((n,f)=>n+f.additions,0);
  const removed=files.reduce((n,f)=>n+f.deletions,0);
  const fileList=files.slice(0,12).map(f=>'- '+f.filename.replace(/[\r\n`<>@]/g,' ')).join('\n');
  return ['**Hikiuke automated review**', 'Reviewed commit `'+sha+'`.',
    'Changed '+files.length+' file(s), with '+added+' additions and '+removed+' deletions.',fileList,
    'Test result: **'+conclusion+'** · ['+checkName+']('+url+')',
    conclusion==='success'?'The test run passed on this revision.':'Inspect the linked test output before merging.',
    '<!-- hikiuke-review:'+sha+' -->'].join('\n\n');
}
