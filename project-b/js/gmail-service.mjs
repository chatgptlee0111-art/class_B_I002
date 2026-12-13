export const GMAIL_SCOPE='https://www.googleapis.com/auth/gmail.readonly';
const base='https://gmail.googleapis.com/gmail/v1/users/me';
export class GmailError extends Error {constructor(code,message){super(message);this.code=code;}}
export function gmailError(status,data={}) {
  const details=JSON.stringify(data);
  if(status===401) return new GmailError('EXPIRED','Gmail 授權已到期，請重新連線。');
  if(/SERVICE_DISABLED|accessNotConfigured|has not been used|disabled/i.test(details)) return new GmailError('SETUP','尚未啟用 porjectb 專案的 Gmail API，請依 Gmail 設定說明啟用。');
  if(status===403) return new GmailError('PERMISSION','Gmail 權限不足或學校管理員阻擋，請重新授權唯讀權限並確認帳號政策。');
  if(status===429) return new GmailError('QUOTA','Gmail 讀取頻率已達限制，請稍後重試。');
  return new GmailError('REQUEST','Gmail 讀取失敗，請稍後重試。');
}
export function decodeBody(data='') {
  try {return new TextDecoder('utf-8').decode(Uint8Array.from(atob(data.replace(/-/g,'+').replace(/_/g,'/')),character=>character.charCodeAt(0)));}
  catch {throw new GmailError('ENCODING','這封信的編碼無法解析，請至 Gmail 查看原文。');}
}
export function header(payload,name) {return String(payload?.headers?.find(h=>h.name.toLowerCase()===name.toLowerCase())?.value||'');}
export function mailMetadata(message) {
  const from=header(message.payload,'From');
  return {id:message.id,subject:header(message.payload,'Subject')||'（無主旨）',from,sender:(from.match(/<([^<>]+)>/)?.[1]||from).trim().toLowerCase(),publishedAt:Number(message.internalDate)>0?new Date(Number(message.internalDate)).toISOString():null};
}
export function extractMailText(payload,htmlToText) {
  const plain=[],html=[];
  function visit(part){if(part.filename||part.body?.attachmentId)return;if(part.mimeType==='text/plain'&&part.body?.data)plain.push(decodeBody(part.body.data));else if(part.mimeType==='text/html'&&part.body?.data)html.push(decodeBody(part.body.data));for(const child of part.parts||[])visit(child);}
  visit(payload);const text=plain.length?plain.join('\n'):html.map(htmlToText).join('\n');
  if(!text.trim())throw new GmailError('EMPTY','信件沒有可整理的文字內容；附件、加密信件與 eeclass 登入頁不會讀取。');
  return text.trim();
}
export function htmlMailToText(html) {
  // Parse an inert document; never attach mail HTML or load its images into the page.
  const template=document.createElement('template');template.innerHTML=html;
  const parsed=template.content;
  parsed.querySelectorAll('script,style,iframe,object,embed,svg,img,link,meta,form').forEach(element=>element.remove());
  parsed.querySelectorAll('br').forEach(element=>element.replaceWith('\n'));
  parsed.querySelectorAll('p,div,li,tr,h1,h2,h3').forEach(element=>element.append('\n'));
  return parsed.textContent.replace(/\n[ \t]+/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
export class GmailService {
  #token; #fetch;
  constructor(token,fetcher=(...args)=>globalThis.fetch(...args)){this.#token=token;this.#fetch=fetcher;}
  disconnect(){this.#token=null;}
  async request(path,params={}) {
    if(!this.#token)throw new GmailError('EXPIRED','請先連線 Gmail。');
    const url=new URL(base+path);for(const [key,value] of Object.entries(params))if(value!==undefined&&value!=='')url.searchParams.set(key,String(value));
    const response=await this.#fetch(url,{headers:{Authorization:'Bearer '+this.#token},cache:'no-store',signal:AbortSignal.timeout(20000)});
    if(!response.ok){const error=gmailError(response.status,await response.json().catch(()=>({})));if(response.status===401)this.disconnect();throw error;}
    return response.json();
  }
  profile(){return this.request('/profile');}
  async list(query,pageToken='') {
    const data=await this.request('/messages',{q:query,maxResults:25,pageToken,includeSpamTrash:false});
    // Fetch only headers for the list. Full bodies are read only after selecting one message.
    const rows=[];const ids=data.messages||[];
    for(let start=0;start<ids.length;start+=4){const batch=await Promise.all(ids.slice(start,start+4).map(row=>this.request('/messages/'+encodeURIComponent(row.id),{format:'metadata',fields:'id,internalDate,payload/headers'})));rows.push(...batch.map(mailMetadata));}
    return {messages:rows,nextPageToken:data.nextPageToken||''};
  }
  async message(id){const result=await this.request('/messages/'+encodeURIComponent(id),{format:'full'});const metadata=mailMetadata(result),messageId=header(result.payload,'Message-ID');return {...metadata,body:extractMailText(result.payload,htmlMailToText),sourceUrl:'https://mail.google.com/mail/u/0/#search/'+encodeURIComponent(messageId?'rfc822msgid:'+messageId:metadata.subject)};}
}
