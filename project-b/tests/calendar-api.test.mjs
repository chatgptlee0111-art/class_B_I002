import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';

// Exercise the actual browser client's method without loading remote Firebase SDKs.
const source=await readFile(new URL('../js/firebase-client.mjs',import.meta.url),'utf8');
const method=source.slice(source.indexOf('      async syncGoogleCalendarItem('),source.indexOf('      async removeGoogleCalendarItem('));
function setup(statuses){
  const calls=[];
  const fetch=async(url,options)=>{calls.push({url,...options});const status=statuses.shift() || (options.method==='GET'?200:0);assert.ok(status,'unexpected API request');return {status,ok:status>=200&&status<300,json:async()=>options.method==='GET'?({id:url.split('/').pop(),status:'confirmed'}):({error:{message:'simulated failure'}})};};
  const client=new Function('fetch','crypto','TextEncoder','AppError',`const auth={currentUser:{uid:'test-user'}},calendarAccessToken='test-token',calendarTokenUid='test-user';let calendarEventLink=null;return {${method}}`)(fetch,webcrypto,TextEncoder,Error);
  return {client,calls};
}
const item={id:'test-item',title:'Test',date:'2026-12-18',dueTime:'15:00',kind:'exam'};
test('Calendar explicitly restores cancelled events to confirmed',async()=>{const {client,calls}=setup([200]);await client.syncGoogleCalendarItem({...item,googleCalendarEventId:'cancelled123'});assert.equal(JSON.parse(calls[0].body).status,'confirmed');assert.match(calls[0].url,/cancelled123$/);});
test('Calendar preserves stored event ID and updates reminder',async()=>{const {client,calls}=setup([200]);assert.equal(await client.syncGoogleCalendarItem({...item,googleCalendarEventId:'saved123'},{reminderMinutes:60}),'saved123');assert.match(calls[0].url,/saved123$/);assert.equal(JSON.parse(calls[0].body).reminders.overrides[0].minutes,60);});
test('Calendar inserts when PATCH returns 404',async()=>{const {client,calls}=setup([404,200]);await client.syncGoogleCalendarItem(item);assert.deepEqual(calls.filter(c=>c.method!=='GET').map(c=>c.method),['PATCH','POST']);});
test('Calendar retries PATCH after insert conflict',async()=>{const {client,calls}=setup([404,409,200]);await client.syncGoogleCalendarItem(item);assert.deepEqual(calls.filter(c=>c.method!=='GET').map(c=>c.method),['PATCH','POST','PATCH']);});
for(const statuses of [[404,404],[404,409,404],[409],[403],[410]])test(`Calendar does not report success on API failures ${statuses.join('/')}`,async()=>{const {client}=setup([...statuses]);await assert.rejects(()=>client.syncGoogleCalendarItem(item));});
test('Reconnect queue includes existing synced items so failed edits can retry',async()=>{const app=await readFile(new URL('../js/app.mjs',import.meta.url),'utf8');const start=app.indexOf('const pending=',app.indexOf('async function syncCalendarQueue'));const end=app.indexOf(';let synced',start);const evaluate=new Function('repo',app.slice(start,end)+';return pending;');const rows=[{id:'edited',googleCalendarSync:true,googleCalendarEventId:'existing'},{id:'new',googleCalendarSync:true},{id:'deleted',status:'deleted',googleCalendarEventId:'pendingDelete'},{id:'local',googleCalendarSync:false}];assert.deepEqual(evaluate({read:()=>({items:rows})}).map(x=>x.id),['edited','new','deleted']);});
