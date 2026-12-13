import test from 'node:test';
import assert from 'node:assert/strict';
import {GmailService,decodeBody,extractMailText,gmailError,mailMetadata} from '../js/gmail-service.mjs';
import {normalizeGmailDraft,analyzeGmail} from '../js/gmail-ai.mjs';
import {MockAuth,MockRepository} from '../js/services.mjs';
import {seed} from '../js/fixtures.mjs';
import {sourceKey} from '../js/domain.mjs';
const encoded=text=>Buffer.from(text).toString('base64url');
test('Gmail default fetch preserves the browser global receiver',async()=>{
  const original=globalThis.fetch;
  let called=false;
  globalThis.fetch=async function(url,options){assert.equal(this,globalThis);assert.equal(new URL(url).pathname,'/gmail/v1/users/me/profile');assert.equal(options.headers.Authorization,'Bearer synthetic-token');called=true;return {ok:true,json:async()=>({emailAddress:'test@example.org'})};};
  try{assert.deepEqual(await new GmailService('synthetic-token').profile(),{emailAddress:'test@example.org'});assert.equal(called,true);}finally{globalThis.fetch=original;}
});
const raw='電子學作業請於2026/12/18 18:00繳交。';
const result={message:{title:'電子學作業通知',summary:'請於12月18日繳交作業。',kind:'announcement'},items:[{title:'電子學作業',kind:'assignment',courseName:'電子學',date:'2026-12-18',dueTime:'18:00',evidenceText:raw}]};
test('Gmail decodes UTF-8 base64url and excludes attachments and duplicate HTML alternative',()=>{
  assert.equal(decodeBody(encoded(raw)),raw);
  const payload={mimeType:'multipart/mixed',parts:[{mimeType:'multipart/alternative',parts:[{mimeType:'text/plain',body:{data:encoded(raw)}},{mimeType:'text/html',body:{data:encoded('<p>duplicate</p>')}}]},{mimeType:'text/plain',filename:'private.txt',body:{data:encoded('attachment')}}]};
  assert.equal(extractMailText(payload,()=>{throw Error('HTML should not be used');}),raw);
  assert.throws(()=>extractMailText({mimeType:'text/plain',body:{attachmentId:'id'}},x=>x),{code:'EMPTY'});
});
test('Gmail metadata normalizes header case and sender address',()=>{
  const value=mailMetadata({id:'abc',internalDate:'1797156000000',payload:{headers:[{name:'subject',value:'通知'},{name:'FROM',value:'老師 <TEACHER@EXAMPLE.ORG>'}]}});
  assert.equal(value.subject,'通知');assert.equal(value.sender,'teacher@example.org');assert.match(value.publishedAt,/^2026-/);
});
test('Gmail list uses read-only GET, metadata format, 25-message pagination and escaped IDs',async()=>{
  const calls=[];const service=new GmailService('test-token',async(url,options)=>{calls.push({url:new URL(url),options});return {ok:true,json:async()=>url.pathname.endsWith('/messages')?{messages:[{id:'id/1'}],nextPageToken:'next'}:{id:'id/1',payload:{headers:[]}}};});
  const list=await service.list('from:teacher@example.org','page');assert.equal(list.nextPageToken,'next');assert.equal(list.messages.length,1);
  assert.equal(calls[0].url.searchParams.get('maxResults'),'25');assert.equal(calls[0].url.searchParams.get('pageToken'),'page');assert.equal(calls[1].url.searchParams.get('format'),'metadata');assert.match(calls[1].url.pathname,/id%2F1$/);
  for(const call of calls){assert.equal(call.options.method,undefined);assert.equal(call.options.headers.Authorization,'Bearer test-token');assert.equal(call.options.cache,'no-store');}
  service.disconnect();await assert.rejects(()=>service.list('query'),{code:'EXPIRED'});
});
test('Gmail 401 clears token and service setup failures have actionable messages',async()=>{
  let count=0;const service=new GmailService('test',async()=>{count++;return {ok:false,status:401,json:async()=>({})};});
  await assert.rejects(()=>service.profile(),{code:'EXPIRED'});await assert.rejects(()=>service.profile(),{code:'EXPIRED'});assert.equal(count,1);
  assert.equal(gmailError(403,{error:{status:'SERVICE_DISABLED'}}).code,'SETUP');assert.equal(gmailError(403).code,'PERMISSION');assert.equal(gmailError(429).code,'QUOTA');
});
test('Gmail AI candidates require actual evidence, map courses, and default to unselected',()=>{
  const draft=normalizeGmailDraft(result,raw,seed().courses);assert.equal(draft.aiUsed,true);assert.equal(draft.items[0].selected,false);assert.equal(draft.items[0].courseId,'c1');
  assert.throws(()=>normalizeGmailDraft({...result,items:[{...result.items[0],evidenceText:'invented'}]},raw,seed().courses),/原文依據/);
  const invalid=normalizeGmailDraft({...result,items:[{...result.items[0],date:'2026-02-30',dueTime:'99:00'}]},raw,seed().courses);assert.equal(invalid.items[0].date,null);assert.equal(invalid.items[0].dueTime,null);
});
test('Gmail AI parses fenced JSON and rejects malformed responses and oversize input',async()=>{
  const fake=async()=>({generateContent:async()=>({response:{text:()=> '```json\n'+JSON.stringify(result)+'\n```'}})});
  const value=await analyzeGmail({raw,publishedAt:null,courses:seed().courses},fake);assert.equal(value.message.title,result.message.title);
  await assert.rejects(()=>analyzeGmail({raw:'a'.repeat(6001),courses:[]},fake),/6000/);
  await assert.rejects(()=>analyzeGmail({raw,courses:[]},async()=>({generateContent:async()=>({response:{text:()=> 'not JSON'}})})),/格式無法解析/);
});
test('Confirmed Gmail draft saves accurate AI receipt once without storing raw mail',async()=>{
  const auth=new MockAuth();auth.signIn('demo');const repo=new MockRepository(auth,{getItem:()=>null,setItem:()=>{throw Error('must not persist');}});const db=await repo.load();
  const draft={...normalizeGmailDraft(result,raw,db.courses),raw,semesterId:'s1',courseId:null,sourceUrl:'https://mail.google.com/',publishedAt:null};draft.items[0].selected=true;draft.key=await sourceKey(auth.user.uid,'s1',null,raw);
  await repo.confirmImport(draft);await repo.confirmImport(draft);const stored=repo.read();assert.equal(stored.imports.length,1);assert.equal(stored.imports[0].aiUsed,true);assert.equal(stored.imports[0].modelName,draft.modelName);assert.equal(stored.imports[0].confirmedItemIds.length,1);assert.equal(JSON.stringify(stored).includes('"raw"'),false);
});
