import {GmailService} from './gmail-service.mjs?v=fetch-fix-20261213';
import {analyzeGmail} from './gmail-ai.mjs';
import {evaluateEmailRules,visible} from './domain.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export function initializeGmail({getContext,authorize,openDraft,notify,serviceFactory=token=>new GmailService(token),analyze=analyzeGmail}) {
  let identity='',epoch=0,service=null,loading=false,error='',address='',query='newer_than:30d (作業 OR 考試 OR 講義 OR eeclass)',activeQuery='',next='',rows=[],selected=null,raw='',only=false,aiConsent=false,lastRoute='';
  const currentIdentity=()=>{const {auth}=getContext();return auth.user&&!auth.user.demo?auth.user.uid:'';};
  function clear(){epoch++;service?.disconnect();service=null;rows=[];selected=null;raw='';next='';address='';loading=false;error='';aiConsent=false;activeQuery='';query='newer_than:30d (作業 OR 考試 OR 講義 OR eeclass)';only=false;}
  function hasSemester(){const database=getContext().database;return !!database?.semesters.some(semester=>semester.id===database.preferences.activeSemesterId&&!semester.archived);}
  function sync(){const value=currentIdentity();if(value!==identity){clear();identity=value;}const route=getContext().route;if(lastRoute==='messages'&&route!=='messages'){epoch++;loading=false;selected=null;raw='';aiConsent=false;}lastRoute=route;if(hasSemester()&&error==='請先建立並選擇有效學期。')error='';render();}
  function focusPreview(){const preview=document.querySelector('#gmail-preview');if(!preview)return;preview.focus({preventScroll:true});preview.scrollIntoView({block:'start',behavior:'instant'});}
  function showError(){notify(error);document.querySelector('#gmail-panel [role=alert]')?.scrollIntoView({block:'nearest',behavior:'instant'});}
  function render(){
    const host=document.querySelector('#gmail-panel');if(!host)return;
    const {database}=getContext();const mails=evaluateEmailRules(database.emailRules,rows).filter(row=>!only||row.matches.length);const needsSemester=!!identity&&!hasSemester();
    host.innerHTML=`<div class="card-heading"><div><h2>Gmail 通知整理</h2><p class="small">唯讀連線 · 選信後才讀取內文 · 確認後才保存</p></div></div>${!identity?'<div class="notice">訪客可使用上方示範郵件。讀取真實 Gmail 請先使用 Google 帳號登入。</div>':`<p>連線目前登入帳號的 Gmail，搜尋通知並整理成摘要與行程。Google 將另外要求讀信權限。</p>${needsSemester?'<div class="notice" role="status"><strong>信件已可搜尋；整理成摘要與行程前，請先設定學期。</strong><p>到「個人設定」新增學期，並在「目前學期」選取後按「保存設定」。完成後返回此頁，再選信產生草稿。</p><a href="#/settings">前往個人設定</a></div>':''}<div class="toolbar"><button type="button" data-gmail="connect" ${loading?'disabled':''}>${service?'重新授權':'連線 Gmail（唯讀）'}</button>${service?'<button type="button" data-gmail="disconnect">中斷本頁連線並清除信件</button>':''}<span>${esc(address||'尚未連線')}</span></div><p class="small">權杖與信件僅留本頁記憶體，重新整理或登出即清除；中斷本頁連線不會撤銷 Google 授權，可至 <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Google 帳號</a>移除。沒有背景同步、寄信、刪信或修改已讀狀態。</p><details><summary>首次設定／授權失敗說明</summary><p>專案管理員需在 Google Cloud 專案 porjectb 啟用 Gmail API，並在 Google Auth Platform 設定 Gmail 唯讀範圍。測試模式需加入測試使用者；公開上線需符合 Google OAuth 驗證要求。學校帳號也可能受管理員限制。</p><a href="https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=porjectb" target="_blank" rel="noopener noreferrer">Gmail API 設定</a></details><form id="gmail-search"><label class="field">Gmail 搜尋條件<input name="query" maxlength="500" value="${esc(query)}" required></label><p class="small">例如 newer_than:30d from:老師信箱，或 subject:作業。每頁最多 25 封，清單只讀取主旨、寄件者與時間。</p><button class="primary" ${loading||!service?'disabled':''}>${loading?'處理中…':'搜尋通知信'}</button></form><label class="inline"><input type="checkbox" name="gmail-only" ${only?'checked':''}>只顯示符合個人設定篩選規則的信件</label><div role="alert" class="form-error">${esc(error)}${error==='請先建立並選擇有效學期。'?' <a href="#/settings">前往個人設定</a>':''}</div><p role="status">${loading?'正在處理，請稍候…':rows.length?'本次已讀取 '+rows.length+' 封信件標頭；篩選後 '+mails.length+' 封。':'尚未取得信件；連線後請按搜尋。'}</p>${mails.map(mail=>`<article class="message"><div class="task-content"><h3>${esc(mail.subject)}</h3><p>${esc(mail.from)}</p><small>${esc(mail.publishedAt?.slice(0,10)||'日期未知')}${mail.matches.length?' · 符合篩選規則':''}</small></div><button type="button" data-gmail="select" data-id="${esc(mail.id)}" ${loading?'disabled':''}>${selected?.id===mail.id?'查看已讀取內文':'讀取與整理'}</button></article>`).join('')}${next?`<button type="button" data-gmail="more" ${loading?'disabled':''}>載入下一頁</button>`:''}${selected?`<section class="gmail-preview" id="gmail-preview" tabindex="-1" aria-labelledby="gmail-preview-heading"><h3 id="gmail-preview-heading">${esc(selected.subject)}</h3><p>${esc(selected.from)}</p><div class="notice" role="status">信件內文已讀取。請核對下方文字；若要整理摘要與行程，請勾選同意後按「產生 Gemini 摘要與行程草稿」。</div><label class="field">準備整理的文字（可刪減，最多 6000 字）<textarea name="gmail-raw" rows="10" maxlength="6000">${esc(raw)}</textarea></label><p class="small">只整理此文字；不讀附件或連結後方的 eeclass 內容。完整原文不會保存至 Firestore。${selected.truncated?'原信超過 6000 字，目前僅帶入前段；請先到 Gmail 核對完整內容。':''}</p><label class="inline"><input name="gmail-ai-consent" type="checkbox" ${aiConsent?'checked':''}>同意將這份文字、寄件日期與本學期課名傳送至 Google Gemini 產生草稿</label><button type="button" class="primary" data-gmail="analyze" ${loading?'disabled':''}>產生 Gemini 摘要與行程草稿</button><p class="small">候選事項預設不勾選，核對後才確認保存；保存內容包含摘要與採用事項的短原文依據。</p><button type="button" data-gmail="close-preview" ${loading?'disabled':''}>關閉信件預覽</button></section>`:''}`}`;
  }
  async function run(work,showPreview=false){
    if(loading)return;
    const version=epoch,uid=identity;
    const same=()=>version===epoch&&uid===currentIdentity();
    loading=true;error='';render();
    try{await work(same);}
    catch(exception){
      if(same()){
        error=exception.code==='auth/popup-blocked'?'請允許 Google 授權彈出視窗，並使用 Safari 或 Chrome 開啟本站後重試。':exception.message||'操作失敗，請稍後重試。';
        if(exception.code==='EXPIRED'){service?.disconnect();service=null;rows=[];selected=null;raw='';address='';next='';}
      }
    }finally{
      if(same()){
        loading=false;render();
        if(error)showError();
        else if(showPreview&&selected){focusPreview();notify('已讀取信件內文。請先核對文字，再決定是否產生 Gemini 草稿。');}
      }
    }
  }
  async function load(more,same){const result=await service.list(more?activeQuery:query,more?next:'');if(!same())return;rows=more?[...rows,...result.messages.filter(row=>!rows.some(existing=>existing.id===row.id))]:result.messages;next=result.nextPageToken;if(!more)activeQuery=query;selected=null;raw='';}
  document.addEventListener('input',event=>{if(event.target.name==='gmail-raw')raw=event.target.value;if(event.target.closest('#gmail-search'))query=event.target.value;});
  document.addEventListener('change',event=>{if(event.target.name==='gmail-only'){only=event.target.checked;render();}if(event.target.name==='gmail-ai-consent')aiConsent=event.target.checked;});
  document.addEventListener('submit',event=>{if(event.target.id!=='gmail-search')return;event.preventDefault();event.stopImmediatePropagation();if(service)void run(same=>load(false,same));},true);
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-gmail]');if(!button)return;
    const action=button.dataset.gmail;
    if(action==='disconnect'){clear();render();return;}
    if(loading)return;
    if(action==='close-preview'){selected=null;raw='';aiConsent=false;render();return;}
    if(action==='connect')void run(async same=>{const token=await authorize();if(!same())return;const candidate=serviceFactory(token);try{const profile=await candidate.profile();if(!same()){candidate.disconnect();return;}if(profile.emailAddress?.toLowerCase()!==getContext().auth.user.email?.toLowerCase())throw Error('信箱與目前登入帳號不一致，請重新連線。');service?.disconnect();service=candidate;address=profile.emailAddress;rows=[];next='';selected=null;raw='';aiConsent=false;}catch(error){candidate.disconnect();throw error;}});
    if(action==='search'&&service)void run(same=>load(false,same));
    if(action==='more'&&service)void run(same=>load(true,same));
    if(action==='select'&&service&&selected?.id===button.dataset.id){focusPreview();return;}if(action==='select'&&service)void run(async same=>{const mail=await service.message(button.dataset.id);if(!same())return;const content=mail.subject+'\n'+mail.body;selected={...mail,body:undefined,truncated:content.length>6000};raw=content.slice(0,6000);aiConsent=false;},true);
    if(action==='analyze'&&selected){if(!aiConsent){error='請先勾選同意傳送這份文字至 Gemini。';render();showError();return;}void run(async same=>{const {database}=getContext();const semesterId=database.preferences.activeSemesterId;if(!database.semesters.some(semester=>semester.id===semesterId&&!semester.archived))throw Error('請先建立並選擇有效學期。');const content=raw,mail={...selected};const courses=database.courses.filter(course=>!course.archived&&visible(database,{semesterId:course.semesterId}));const result=await analyze({raw:content,publishedAt:mail.publishedAt,courses});if(!same())return;if(getContext().database.preferences.activeSemesterId!==semesterId)throw Error('學期已變更，請重新產生草稿。');const opened=await openDraft({...result,raw:content,semesterId,courseId:null,sourceUrl:mail.sourceUrl.replace('/mail/u/0/','/mail/?authuser='+encodeURIComponent(address)),publishedAt:mail.publishedAt});if(!same()||opened===false)return;selected=null;raw='';aiConsent=false;notify('Gemini 草稿已產生，請核對後保存。');});}
  });
  return {sync};
}
