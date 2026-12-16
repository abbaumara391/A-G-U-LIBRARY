const MAX_BODY_BYTES=4*1024*1024;
const MAX_FILE_BYTES=1024*1024;
const REQUIRED=["index.html","app.js","data.js"];
const OWNER="abbaumara391", REPO="A-G-U-LIBRARY";
const BRANCHES=["v2-cleanup-cloudflare","main"];

function json(data,status=200,origin=null){
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Vary":"Origin"};
 if(origin){headers["Access-Control-Allow-Origin"]=origin;headers["Access-Control-Allow-Headers"]="Content-Type, Authorization";headers["Access-Control-Allow-Methods"]="POST, OPTIONS";}
 return new Response(JSON.stringify(data),{status,headers});
}
function originOf(request){const o=request.headers.get("Origin");return o&&o===new URL(request.url).origin?o:null;}
export async function onRequestOptions({request}){
 const o=originOf(request);if(!o)return new Response(null,{status:403});
 return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":o,"Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
}
function payloadClaims(token){
 const p=token.split(".");if(p.length!==3)throw new Error("Invalid token");
 const b=p[1].replace(/-/g,"+").replace(/_/g,"/");
 return JSON.parse(atob(b+"=".repeat((4-b.length%4)%4)));
}
function folderPath(value){
 const parts=String(value||"").replace(/\\/g,"/").split("/");
 if(parts.length<2||parts[0]!=="Books"||parts.some(x=>!x||x==="."||x===".."||!/^[a-zA-Z0-9._-]{1,80}$/.test(x)))throw new Error("Choose a valid destination folder inside Books/.");
 return parts.join("/");
}
function base64Content(value,name){
 let b=String(value||"");if(b.startsWith("data:")){const i=b.indexOf(",");if(i<0)throw new Error("Invalid data URL: "+name);b=b.slice(i+1);}
 if(!b||b.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(b))throw new Error("Invalid base64 content: "+name);
 let raw;try{raw=atob(b);}catch{throw new Error("Invalid base64 content: "+name);}
 if(raw.length>MAX_FILE_BYTES)throw new Error(name+" exceeds 1 MB.");return b;
}
async function github(url,token,options={}){
 const r=await fetch(url,{...options,headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",...(options.headers||{})}});
 const t=await r.text();let d={};try{d=t?JSON.parse(t):{};}catch{}
 if(!r.ok)throw new Error(d.message||"GitHub API error "+r.status);return d;
}
export async function onRequestPost({request,env}){
 const origin=originOf(request);if(!origin)return json({error:"Cross-origin requests are not allowed."},403);
 try{
  const token=env.AGU_GITHUB_TOKEN,supabase=String(env.SUPABASE_URL||"").replace(/\/$/,""),anon=env.SUPABASE_ANON_KEY,branch=String(env.AGU_BOOK_PUBLISH_BRANCH||"").trim();
  if(!token)return json({error:"AGU_GITHUB_TOKEN is not configured."},500,origin);
  if(!supabase||!anon)return json({error:"Supabase configuration is incomplete."},500,origin);
  if(!BRANCHES.includes(branch))return json({error:"Set AGU_BOOK_PUBLISH_BRANCH to the approved branch."},500,origin);
  const auth=request.headers.get("Authorization")||"",m=auth.match(/^Bearer (.+)$/);if(!m)return json({error:"Administrator login is required."},401,origin);
  const access=m[1],size=Number(request.headers.get("Content-Length")||0);if(size>MAX_BODY_BYTES)return json({error:"Request exceeds 4 MB."},413,origin);
  const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>MAX_BODY_BYTES)return json({error:"Request exceeds 4 MB."},413,origin);
  // Auth endpoint verifies the signature/expiry of this exact access token.
  const ur=await fetch(supabase+"/auth/v1/user",{headers:{Authorization:"Bearer "+access,apikey:anon}});
  if(!ur.ok)return json({error:"Invalid or expired session. Sign in again."},401,origin);
  const user=await ur.json();if(!user.id)return json({error:"Unable to verify user."},401,origin);
  // Claims are trusted only after successful Auth server validation above.
  let c;try{c=payloadClaims(access);}catch{return json({error:"Invalid session token."},401,origin);}
  const aud=c.aud==="authenticated"||(Array.isArray(c.aud)&&c.aud.includes("authenticated"));
  if(c.sub!==user.id||c.role!=="authenticated"||c.iss!==supabase+"/auth/v1"||!aud||Number(c.exp)<=Math.floor(Date.now()/1000))return json({error:"Session token is not valid for this account."},401,origin);
  if(c.aal!=="aal2")return json({error:"Administrator MFA is required. Complete authenticator verification first."},403,origin);
  const admin=await fetch(supabase+"/rest/v1/admin_users?user_id=eq."+encodeURIComponent(user.id)+"&select=user_id&limit=1",{headers:{Authorization:"Bearer "+access,apikey:anon}});
  if(!admin.ok)return json({error:"Administrator verification failed. Check admin_users access policies."},403,origin);
  const rows=await admin.json();if(!Array.isArray(rows)||rows.length!==1)return json({error:"This account is not authorized to publish textbooks."},403,origin);
  let body;try{body=JSON.parse(raw);}catch{return json({error:"Invalid JSON."},400,origin);}
  const folder=folderPath(body.folder),files=Array.isArray(body.files)?body.files:[];
  if(files.length!==3)return json({error:"A textbook must contain exactly index.html, app.js and data.js."},400,origin);
  const normalized=files.map(f=>({name:String(f?.name||"").trim(),content:base64Content(f?.content,String(f?.name||"file"))}));
  const names=normalized.map(f=>f.name);
  if(new Set(names).size!==3||REQUIRED.some(n=>!names.includes(n))||names.some(n=>!REQUIRED.includes(n)))return json({error:"Only index.html, app.js and data.js are accepted. Extra or duplicate files are prohibited."},400,origin);
  // One Git tree and one commit; branch advances once after all three blobs exist.
  const api="https://api.github.com/repos/"+OWNER+"/"+REPO;
  const ref=await github(api+"/git/ref/heads/"+encodeURIComponent(branch),token),parent=ref?.object?.sha;if(!parent)throw new Error("Could not read target branch.");
  const parentCommit=await github(api+"/git/commits/"+parent,token),baseTree=parentCommit?.tree?.sha;if(!baseTree)throw new Error("Could not read current Git tree.");
  const entries=await Promise.all(normalized.map(async f=>{
   const b=await github(api+"/git/blobs",token,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({content:f.content,encoding:"base64"})});
   if(!b.sha)throw new Error("GitHub did not create "+f.name);return {path:folder+"/"+f.name,mode:"100644",type:"blob",sha:b.sha};
  }));
  const tree=await github(api+"/git/trees",token,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({base_tree:baseTree,tree:entries})});
  if(!tree.sha)throw new Error("GitHub did not create textbook tree.");
  const commit=await github(api+"/git/commits",token,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:"A G U LIBRARY: publish textbook in "+folder,tree:tree.sha,parents:[parent]})});
  if(!commit.sha)throw new Error("GitHub did not create publication commit.");
  await github(api+"/git/refs/heads/"+encodeURIComponent(branch),token,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({sha:commit.sha,force:false})});
  return json({success:true,message:"Textbook published in one GitHub commit.",repository:OWNER+"/"+REPO,branch,folder,files:REQUIRED},200,origin);
 }catch(e){return json({success:false,error:e?.message||"Textbook publishing failed."},400,origin);}
}
