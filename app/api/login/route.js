import {allowOrigin,permitLogin,readJSON,secretOK,newSession,cookie,headers} from '../../../lib/core.mjs';
export const runtime='nodejs';
export async function POST(req){
  if(!allowOrigin(req))return new Response('origin rejected',{status:403,headers});
  if(!permitLogin())return new Response('try again in a minute',{status:429,headers});
  let body;try{body=await readJSON(req,4096);}catch{return new Response('invalid body',{status:400,headers});}
  if(!secretOK(body?.password,process.env.ADMIN_PASSWORD,20))return new Response('invalid password',{status:401,headers});
  return new Response('ok',{headers:{...headers,'Set-Cookie':cookie(newSession(),28800)}});
}
