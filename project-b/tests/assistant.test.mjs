import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../js/fixtures.mjs';
import {validate} from '../js/domain.mjs';
import {parseAssistantRequest,matchingAssistantItems,assistantContext,newAssistantItem,updatedAssistantItem} from '../js/assistant-domain.mjs';
import {assistantError} from '../js/assistant-service.mjs';
const now=new Date('2026-12-13T00:30:00+08:00');
test('assistant resolves Taipei tomorrow and Chinese afternoon time into a valid Project B draft',()=>{
  const db=seed(),request=parseAssistantRequest('新增明天下午三點「電子學作業」',now,db.courses);
  assert.equal(request.date,'2026-12-14');assert.equal(request.time,'15:00');
  const item=newAssistantItem(db,request);assert.equal(item.title,'電子學作業');assert.equal(item.courseId,'c1');assert.equal(item.kind,'assignment');validate('items',item,db);
});
test('assistant recognizes exam and invalid dates without guessing',()=>{
  const db=seed();assert.equal(newAssistantItem(db,parseAssistantRequest('新增12/18上午九點「電子學期末考」',now,db.courses)).kind,'exam');
  const invalid=parseAssistantRequest('新增2026/02/30「作業」',now,db.courses);assert.equal(invalid.date,'');assert.match(invalid.warning,/日期無效/);
});
test('assistant keeps questions and negative commands out of action flow',()=>{
  for(const text of ['不要刪除所有事項','如何新增作業','可以修改嗎？','如果刪除全部行程'])assert.equal(parseAssistantRequest(text,now),null);
});
test('assistant updates only selected date and time and preserves source metadata',()=>{
  const db=seed(),original={...db.items[0],kind:'exam',endTime:'23:59',source:'announcement',evidenceText:'original'};
  const request=parseAssistantRequest('把「電子學作業 04」改到12/18 18:30',now,db.courses);
  const updated=updatedAssistantItem(original,request);assert.equal(updated.date,'2026-12-18');assert.equal(updated.dueTime,'18:30');assert.equal(updated.endTime,null);assert.equal(updated.source,'announcement');assert.equal(updated.evidenceText,'original');assert.equal(original.date,db.items[0].date);
});
test('assistant never matches an unscoped delete-all and excludes deleted/other-semester records',()=>{
  const db=seed();db.items.push({...db.items[0],id:'foreign',semesterId:'other'},{...db.items[0],id:'deleted',status:'deleted'});
  assert.deepEqual(matchingAssistantItems(db,parseAssistantRequest('刪除全部行程',now,db.courses)),[]);
  assert.deepEqual(matchingAssistantItems(db,{action:'delete',all:true,date:db.items[0].date}).map(item=>item.id),['i1']);
});
test('assistant limits shared context and omits private notes, teachers, IDs and raw imports',()=>{
  const db=seed();db.items=Array.from({length:125},(_,index)=>({...db.items[0],id:'item'+index}));
  const context=assistantContext(db),json=JSON.stringify(context);assert.equal(context.items.length,100);
  for(const key of ['notes','teacher','sourceMessageId','emailRules','evidenceText'])assert.equal(json.includes('"'+key+'"'),false);
});
test('assistant explains transient errors without exposing raw error content',()=>{
  assert.match(assistantError(Error('429 secret-token')),/額度/);assert.match(assistantError(Error('app-check 403')),/驗證/);assert.match(assistantError(Error('timeout')),/逾時/);assert.equal(assistantError(Error('private-details')).includes('private-details'),false);
});
