import { App, Octokit } from 'octokit';
import { createHmac, timingSafeEqual } from 'node:crypto';
export function configured() {
  return ['GITHUB_APP_ID','GITHUB_APP_SLUG','GITHUB_APP_PRIVATE_KEY','GITHUB_CLIENT_ID','GITHUB_CLIENT_SECRET','GITHUB_WEBHOOK_SECRET'].every(k => Boolean(process.env[k]));
}
export function app() {
  if (!configured()) throw new Error('GitHub App setup is required');
  return new App({appId:process.env.GITHUB_APP_ID,privateKey:process.env.GITHUB_APP_PRIVATE_KEY.replaceAll('\\n','\n')});
}
export function verifySignature(body, signature, secret = process.env.GITHUB_WEBHOOK_SECRET) {
  if (!secret || !/^sha256=[0-9a-f]{64}$/.test(signature ?? '')) return false;
  const expected = createHmac('sha256',secret).update(body).digest();
  return timingSafeEqual(expected,Buffer.from(signature.slice(7),'hex'));
}
export async function verifyUserInstallation(code, installation, state) {
  const res=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{accept:'application/json','content-type':'application/json'},body:JSON.stringify({
    client_id:process.env.GITHUB_CLIENT_ID,client_secret:process.env.GITHUB_CLIENT_SECRET,code,
    redirect_uri:new URL('/api/github/return',process.env.BETTER_AUTH_URL).href
  }),signal:AbortSignal.timeout(15000)});
  const token=(await res.json()).access_token;
  if (!res.ok || !token) throw new Error('GitHub authorization failed');
  const user=new Octokit({auth:token});
  const viewer=(await user.rest.users.getAuthenticated()).data;
  const installs=await user.paginate(user.rest.apps.listInstallationsForAuthenticatedUser,{per_page:100});
  const match=installs.find(item=>String(item.id)===String(installation));
  // Personal workspaces may claim installations on their own GitHub account.
  if (!match || match.account?.type!=='User' || match.account.login.toLowerCase()!==viewer.login.toLowerCase()) throw new Error('Choose an installation on your own GitHub account');
  return match.account.login;
}
export async function installedRepos(installation) {
  const gh=await app().getInstallationOctokit(Number(installation));
  return (await gh.paginate(gh.rest.apps.listReposAccessibleToInstallation,{per_page:100})).map(repo=>({id:String(repo.id),name:repo.full_name}));
}
