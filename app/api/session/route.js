import {sessionValid,tokenFrom,headers} from '../../../lib/core.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
export function GET(req){return new Response(null,{status:sessionValid(tokenFrom(req))?204:401,headers});}
