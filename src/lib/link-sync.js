const ISSUER = "https://atdev-accounts.cristopheriguaran-7.workers.dev";
const CLIENT_ID = "elemgirls-link";
const REDIRECT_URI = "https://reaccionador2jeje.github.io/ElemGirls-Link/";
const SYNC_URL = ISSUER + "/api/apps/elemgirls-link/sync";
const TOKEN_KEY = "eglink-atdev-oauth-v1";
let syncTimer = null;
let syncing = false;
function readSession() { try { return JSON.parse(sessionStorage.getItem(TOKEN_KEY) || "{}"); } catch { return {}; } }
function writeSession(value) { sessionStorage.setItem(TOKEN_KEY, JSON.stringify(value)); }
function clearSession() { sessionStorage.removeItem(TOKEN_KEY); }
function b64url(bytes) { let binary=""; bytes.forEach(value=>binary+=String.fromCharCode(value)); return btoa(binary).replaceAll("+","-").replaceAll("/","_").replace(/=+$/g,""); }
function randomValue(size) { return b64url(crypto.getRandomValues(new Uint8Array(size))); }
export function getLinkSyncStatus() { const saved=readSession(); return {authenticated:Boolean(saved.access_token||saved.refresh_token),user:saved.user||null}; }
export async function beginLinkLogin() {
  if(!crypto.subtle) throw new Error("Este navegador necesita HTTPS para iniciar sesión de forma segura.");
  const verifier=randomValue(48), challenge=b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)))), state=randomValue(24);
  sessionStorage.setItem("eglink-pkce-verifier",verifier); sessionStorage.setItem("eglink-oauth-state",state);
  const params=new URLSearchParams({response_type:"code",client_id:CLIENT_ID,redirect_uri:REDIRECT_URI,scope:"openid profile email offline_access",state,code_challenge:challenge,code_challenge_method:"S256"});
  location.assign(ISSUER+"/oauth/authorize?"+params.toString());
}
export async function finishLinkLogin() {
  const params=new URLSearchParams(location.search), code=params.get("code"), error=params.get("error");
  if(!code&&!error) return null;
  const expected=sessionStorage.getItem("eglink-oauth-state"), returned=params.get("state"), verifier=sessionStorage.getItem("eglink-pkce-verifier");
  history.replaceState({},document.title,REDIRECT_URI);
  sessionStorage.removeItem("eglink-oauth-state"); sessionStorage.removeItem("eglink-pkce-verifier");
  if(error) throw new Error(params.get("error_description")||error);
  if(!expected||returned!==expected||!verifier) throw new Error("La validación OAuth state/PKCE no coincide. Vuelve a iniciar sesión.");
  const response=await fetch(ISSUER+"/oauth/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"authorization_code",client_id:CLIENT_ID,code,redirect_uri:REDIRECT_URI,code_verifier:verifier})});
  const tokens=await response.json();
  if(!response.ok||!tokens.access_token) throw new Error(tokens.error_description||tokens.error||"AtDev Accounts no pudo emitir la sesión.");
  const userResponse=await fetch(ISSUER+"/oauth/userinfo",{headers:{Authorization:"Bearer "+tokens.access_token}}), user=await userResponse.json();
  if(!userResponse.ok||!user.sub) throw new Error("No se pudo verificar el perfil de AtDev Accounts.");
  const saved={access_token:tokens.access_token,refresh_token:tokens.refresh_token||"",expires_at:Date.now()+Number(tokens.expires_in||3600)*1000,user:{id:user.sub,name:user.name||user.preferred_username||"Cuenta AtDev",email:user.email||""}};
  writeSession(saved); return saved.user;
}
async function accessToken() {
  const saved=readSession();
  if(saved.access_token&&Number(saved.expires_at)>Date.now()+60000) return saved.access_token;
  if(!saved.refresh_token) throw new Error("Tu sesión de AtDev expiró. Vuelve a iniciar sesión.");
  const response=await fetch(ISSUER+"/oauth/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",client_id:CLIENT_ID,refresh_token:saved.refresh_token})}), tokens=await response.json();
  if(!response.ok||!tokens.access_token){clearSession();throw new Error("La sesión de AtDev expiró o fue revocada. Inicia sesión nuevamente.");}
  writeSession({...saved,access_token:tokens.access_token,refresh_token:tokens.refresh_token||saved.refresh_token,expires_at:Date.now()+Number(tokens.expires_in||3600)*1000});
  return tokens.access_token;
}
export async function fetchLinkSync() {
  const token=await accessToken(), response=await fetch(SYNC_URL,{headers:{Authorization:"Bearer "+token}}), data=await response.json();
  if(!response.ok) throw new Error(data.detail||"No se pudieron recuperar los datos de Link Sync.");
  return data;
}
export async function linkSyncNow(payload) {
  clearTimeout(syncTimer);
  if(syncing) return;
  syncing=true;
  try {
    const token=await accessToken(), response=await fetch(SYNC_URL,{method:"PUT",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({payload})}), data=await response.json();
    if(!response.ok) throw new Error(data.detail||"No se pudieron guardar los datos sincronizados.");
    return data;
  } finally { syncing=false; }
}
export function queueLinkSync(payload) {
  if(!getLinkSyncStatus().authenticated) return;
  clearTimeout(syncTimer); syncTimer=setTimeout(()=>linkSyncNow(payload).catch(error=>console.warn("Link Sync:",error)),1400);
}
export async function linkLogout() {
  const saved=readSession();
  if(saved.refresh_token){try{await fetch(ISSUER+"/oauth/revoke",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token:saved.refresh_token})});}catch{}}
  clearTimeout(syncTimer); clearSession();
}
