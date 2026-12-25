import {GoogleAuth} from 'google-auth-library';
let auth;
export function fcmEnabled(){return process.env.PUSH_FCM_ENABLED==='true'&&Boolean(process.env.FIREBASE_PROJECT_ID);}
export async function sendFcm(job){
 if(!fcmEnabled())throw Object.assign(new Error('Push disabled'),{code:'PUSH_DISABLED'});
 const project=String(process.env.FIREBASE_PROJECT_ID);
 if(!/^[a-z0-9][a-z0-9-]{3,62}$/.test(project))throw Object.assign(new Error('Configuration invalid'),{code:'CONFIGURATION_ERROR'});
 auth??=new GoogleAuth({scopes:['https://www.googleapis.com/auth/firebase.messaging']});
 const client=await auth.getClient(),accessToken=await client.getAccessToken();
 if(!accessToken.token)throw Object.assign(new Error('Authentication unavailable'),{code:'AUTHENTICATION_ERROR'});
 const notification={title:job.title,body:job.body,...(job.image_url?{image:job.image_url}:{})};
 const data={notificationId:String(job.inbox_id),campaignId:String(job.campaign_id),role:job.account_role,target:JSON.stringify(job.target),version:'1'};
 const response=await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(project)}/messages:send`,{
  method:'POST',headers:{Authorization:`Bearer ${accessToken.token}`,'Content-Type':'application/json'},
  body:JSON.stringify({message:{token:job.token,notification,data,android:{priority:'high',ttl:'86400s',collapse_key:`notice-${job.inbox_id}`,notification:{channel_id:'nazarabad_shop',tag:`notice-${job.inbox_id}`,click_action:'NAZARABAD_NOTIFICATION',...(job.image_url?{image:job.image_url}:{})}}}}),signal:AbortSignal.timeout(20000),redirect:'error'
 });
 const body=await response.json();
 if(!response.ok){
  const detail=body.error?.details?.find(item=>String(item['@type']||'').endsWith('google.firebase.fcm.v1.FcmError'));
  throw Object.assign(new Error('FCM rejected request'),{code:detail?.errorCode||body.error?.status||`HTTP_${response.status}`});
 }
 if(typeof body.name!=='string')throw Object.assign(new Error('Invalid FCM response'),{code:'INVALID_RESPONSE'});
 return body.name;
}
