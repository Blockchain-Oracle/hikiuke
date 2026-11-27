import {headers} from 'next/headers';
import {auth} from '../../../packages/core/auth.mjs';
import {work} from '../../../packages/core/reviews.mjs';
import {configured} from '../../../packages/core/github.mjs';
import Workspace from './workspace';
export const dynamic='force-dynamic';
export default async function Page(){
 const session=await auth.api.getSession({headers:await headers()});
 const data=session?{...await work(session.user.id),githubReady:configured(),user:{name:session.user.name,email:session.user.email}}:null;
 return <Workspace initial={JSON.parse(JSON.stringify(data))}/>;
}
