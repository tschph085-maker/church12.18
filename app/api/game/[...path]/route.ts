import {env} from 'cloudflare:workers';
import {handle} from '../../../../server/game';
export const dynamic='force-dynamic';
function requestHandler(request:Request){
 const bindings=env as typeof env & { SHEETS_WEB_APP_URL?:string; SHEETS_SYNC_SECRET?:string; GAME_ADMIN_PASSWORD?:string };
 return handle(request,bindings.DB,{url:bindings.SHEETS_WEB_APP_URL,secret:bindings.SHEETS_SYNC_SECRET},bindings.GAME_ADMIN_PASSWORD);
}
export const GET=requestHandler;
export const POST=requestHandler;
