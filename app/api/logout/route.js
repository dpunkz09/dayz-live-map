import {allowOrigin,tokenFrom,revoke,cookie,headers} from '../../../lib/core.mjs';
export const runtime='nodejs';
export async function POST(req){if(!allowOrigin(req))return new Response('origin rejected',{status:403,headers});revoke(tokenFrom(req));return new Response('ok',{headers:{...headers,'Set-Cookie':cookie('',0)}});}
