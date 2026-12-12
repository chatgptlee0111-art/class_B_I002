import {today,visible,clone,id} from './domain.mjs';
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const chineseNumber = s => /^\d+$/.test(s) ? Number(s) : s==='十'?10:s.includes('十')?(Number({'二':2,'三':3}[s[0]])||1)*10+({'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9}[s.split('十')[1]]||0):({'零':0,'一':1,'二':2,'兩':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9}[s]??NaN);
export function validDate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+'T00:00:00');return !Number.isNaN(d.getTime())&&dayKey(d)===value;
}
export function parseAssistantRequest(text, now=new Date(), courses=[]) {
  now=new Date(today(now)+'T12:00:00');
  const subjects=courses.map(course=>course.name);
  const quoted=text.match(/[「『“"']([^」』”"']+)[」』”"']/);
  const command=quoted?text.replace(quoted[0],' '):text;
  if(/不要|別再|先別|不想|不需要|(?:別|不)(?:再|要)?(?:新增|增加|修改|更改|調整|刪除|刪掉|清除|移除)|取消(?:新增|增加|修改|更改|調整|刪除|刪掉|清除|移除)|假設|假如|假裝|如果|例如|舉例|說明|解釋|能不能|會不會|支援/.test(command)||/[嗎呢][？?]?\s*$/.test(command)||/^(?:請問|我想知道|我該|我應該|請解釋)?(?:如何|怎麼|怎樣|為什麼|什麼)/.test(command.trim()))return null;
  const deletion=/刪除|刪掉|清除|移除/.test(command)||(/取消/.test(command)&&!!(quoted||/行程|活動|預約/.test(command)));
  const update=!deletion&&/(修改|更改|改成|改到|改為|移到|挪到|延到|延後|提前|調整)/.test(command);
  if(!deletion&&!update&&!/(新增|增加|建立|加入|安排|排入|加一|加個|加筆)/.test(command))return null;
  const change=command.match(/(?:修改|更改|改成|改到|改為|移到|挪到|延到|延後|提前|調整)([\s\S]*)/);
  const destination=(update&&change?change[1]:command).replace(quoted?.[0]||'\u0000',' ');
  let remaining=destination,date='',time='',warning='';
  let match=remaining.match(/(?:(\d{4})[年\/-])?(\d{1,2})[月\/-](\d{1,2})(?:日|號)?/);
  if(match){date=`${match[1]||now.getFullYear()}-${match[2].padStart(2,'0')}-${match[3].padStart(2,'0')}`;remaining=remaining.replace(match[0],' ');if(!validDate(date)){date='';warning='日期無效，請在草稿中選擇正確日期。'}}
  else if((match=remaining.match(/大後天|後天|明天|今天|今日|昨天|前天/))){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+({'大後天':3,'後天':2,'明天':1,'今天':0,'今日':0,'昨天':-1,'前天':-2}[match[0]]));date=dayKey(d);remaining=remaining.replace(match[0],' ')}
  else if((match=remaining.match(/(下下|下|本|這)?(?:週|周|星期)([一二三四五六日天])/))){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate());const target='日一二三四五六'.indexOf(match[2].replace('天','日'));if(match[1]){d.setDate(d.getDate()-((d.getDay()+6)%7)+(match[1]==='下下'?14:match[1]==='下'?7:0)+((target+6)%7))}else d.setDate(d.getDate()+((target-d.getDay()+7)%7));date=dayKey(d);remaining=remaining.replace(match[0],' ')}
  if((match=remaining.match(/(凌晨|早上|上午|中午|下午|晚上)?\s*(\d{1,2})[:：](\d{2})/)) || (match=remaining.match(/(凌晨|早上|上午|中午|下午|晚上)?\s*([零一二兩三四五六七八九十\d]{1,3})(?:點|時)(半|[零一二三四五六七八九十\d]{1,3}分?)?/))){
    let hour=chineseNumber(match[2]);const minute=match[3]==='半'?30:match[3]?chineseNumber(match[3].replace('分','')):0;
    if(/下午|晚上/.test(match[1]||'')&&hour<12)hour+=12;
    if(match[1]==='凌晨'&&hour===12)hour=0;
    if(match[1]==='中午'&&hour>=1&&hour<=6)hour+=12;
    if(hour>=0&&hour<24&&minute>=0&&minute<60)time=`${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;
    else warning='時間無效，請在草稿中選擇正確時間。';
    remaining=remaining.replace(match[0],' ');
  }
  if(!time&&/全天/.test(remaining))remaining=remaining.replace('全天',' ');
  const subject=subjects.find(s=>(deletion?command:text).includes(s))||'';
  let title=quoted?.[1]||'';
  let query=title;
  if(update&&!query){query=(text.split(/改成|改到|改為|移到|挪到|延到|延後|提前/)[0]||'').replace(/^(請|麻煩|幫我|把|將|修改|更改|調整|一下)+/g,'').trim();if(query===text.trim())query=''}
  if(!update&&!deletion&&!title){title=remaining.replace(/^(請|麻煩|幫我|替我)+/g,'').replace(/新增|增加|建立|加入|安排|排入|加一個|加一筆|加個|加筆/g,'').replace(/^(一個|一筆|一項|行程|活動|任務|作業|在|於|到|的|，|、|：|:|\s)+/g,'').replace(/[，。！!]+$/,'').trim()}
  const kind=/作業|任務/.test(deletion?command:text)?'task':'event';
  if(deletion){
    let rangeStart='',rangeEnd='';
    const week=remaining.match(/(下下|下|本|這)(?:週|周|星期)(?![一二三四五六日天])/);
    if(week&&!date){const first=new Date(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7)+(week[1]==='下下'?14:week[1]==='下'?7:0));const last=new Date(first);last.setDate(last.getDate()+6);rangeStart=dayKey(first);rangeEnd=dayKey(last);remaining=remaining.replace(week[0],' ')}
    const all=/全部|所有|整個/.test(command);
    let rest=remaining.replace(/刪除|刪掉|清除|移除|取消|全部的?|所有的?|整個|一般|行程|預約|活動|請|麻煩|幫忙|幫我|替我|我的?|把|將|一下|的|在|於|[，。！!、：:\s]/g,'');
    if(subject)rest=rest.replace(subject,'');
    if(!all&&!query)query=rest;
    if(all&&rest)warning='刪除範圍不明確，請使用明確日期、科目或完整行程名稱。';
    if(/除了|以外|除外|之前|之後/.test(command))warning='暫不支援這種刪除範圍，請改用明確日期或行程名稱。';
    return {action:'delete',query,title,date,time,subject,kind,all,rangeStart,rangeEnd,warning};
  }
  if(!update&&!date&&!warning)warning='尚未指定日期，請先補齊。';
  if(/延後|提前|小時|分鐘|到\s*(?:下午|晚上|上午|\d{1,2}[:：])/.test(destination)&&!date)warning='請確認目標日期與時間；相對時長不會自動推算。';
  return {originalText:text,action:update?'update':'create',query,title,date,time,allDay:/全天/.test(destination),subject,kind,warning};
}
export function assistantItems(database) {
  return database.items.filter(item => item.status !== 'deleted' && !item.deletedAt && visible(database,item));
}
export function matchingAssistantItems(database, request) {
  return assistantItems(database).filter(item => {
    if (request.query && !item.title.includes(request.query)) return false;
    if (request.subject && database.courses.find(course => course.id === item.courseId)?.name !== request.subject) return false;
    if (request.action === 'delete' && request.date && item.date !== request.date) return false;
    if (request.rangeStart && (!item.date || item.date < request.rangeStart || item.date > request.rangeEnd)) return false;
    return !!request.query || request.action === 'delete' && request.all && !!(request.date || request.rangeStart || request.subject);
  });
}
export function assistantContext(database) {
  const courses = database.courses.filter(course => course.semesterId === database.preferences.activeSemesterId && !course.archived);
  return {
    today: today(), timezone: 'Asia/Taipei',
    courses: courses.map(course => ({name:course.name})),
    classSessions: database.classSessions.filter(session => visible(database,session) && !session.deletedAt).slice(0,70).map(session => ({course:courses.find(course=>course.id===session.courseId)?.name,weekday:session.weekday,startTime:session.startTime,endTime:session.endTime})),
    items: assistantItems(database).sort((left,right)=>(left.date||'9999').localeCompare(right.date||'9999')).slice(0,100).map(item => ({title:item.title,kind:item.kind,date:item.date,time:item.dueTime,status:item.status,course:courses.find(course=>course.id===item.courseId)?.name||null}))
  };
}
export function newAssistantItem(database, request) {
  const course = database.courses.find(candidate => candidate.name === request.subject && candidate.semesterId === database.preferences.activeSemesterId && !candidate.archived);
  return {id:id(),semesterId:database.preferences.activeSemesterId,courseId:course?.id||null,title:request.title,kind:/考試|期末考|小考|測驗/.test(request.originalText)?'exam':'assignment',date:request.date||null,dueTime:request.time||null,endTime:null,notes:'',evidenceText:'',sourceUrl:null,status:'open',completedAt:null,deletedAt:null,source:'manual',createdVia:'manual',sourceMessageId:null,importId:null};
}
export function updatedAssistantItem(original, request) {
  const item = clone(original);
  if (request.date) item.date = request.date;
  if (request.time) item.dueTime = request.time;
  if (item.kind === 'exam' && request.time) item.endTime = null;
  return item;
}

