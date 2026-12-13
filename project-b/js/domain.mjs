export class AppError extends Error {constructor(code,message){super(message);this.code=code;}}
export const fail=(code,message)=>{throw new AppError(code,message);};
export const id=()=>crypto.randomUUID();
export const clone=x=>structuredClone(x);
export const today=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export const validTime=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function text(s,max,required=false){s=String(s??'').trim();if((required&&!s)||s.length>max)fail('VALIDATION_ERROR',`請填寫有效內容（${required?'1':'0'} 至 ${max} 字）。`);return s;}
export function url(s){s=String(s||'').trim();if(!s)return null;try{if(s.length>2048||!['http:','https:'].includes(new URL(s).protocol))throw 0;return s;}catch{fail('VALIDATION_ERROR','來源網址只接受有效的 http 或 https 網址。');}}
export function validate(kind,d,db){
 const v={...d};
 const ref=(collection,key,nullable=false)=>{if(nullable&&!v[key]){v[key]=null;return;}const r=db[collection]?.find(x=>x.id===v[key]);if(!r||r.archived||(v.semesterId&&collection==='courses'&&r.semesterId!==v.semesterId))fail('VALIDATION_ERROR','請選擇有效且同學期的課程／學期。');};
 if(kind==='semesters'){v.name=text(v.name,40,true);if(!validDate(v.startDate)||!validDate(v.endDate)||v.endDate<v.startDate)fail('VALIDATION_ERROR','學期日期無效，結束不得早於開始。');}
 if(['courses','classSessions','items','messages'].includes(kind))ref('semesters','semesterId');
 if(kind==='courses'){v.name=text(v.name,80,true);v.teacher=text(v.teacher,60);if(!/^#[0-9a-f]{6}$/i.test(v.color))fail('VALIDATION_ERROR','課程色碼無效。');}
 if(kind==='classSessions'){ref('courses','courseId');v.weekday=Number(v.weekday);if(!Number.isInteger(v.weekday)||v.weekday<1||v.weekday>7||!validTime(v.startTime)||!validTime(v.endTime)||v.endTime<=v.startTime)fail('VALIDATION_ERROR','請設定星期與有效時段，結束須晚於開始。');v.room=text(v.room,80);v.notes=text(v.notes,500);}
 if(['items','messages'].includes(kind)){ref('courses','courseId',true);v.title=text(v.title,120,true);v.sourceUrl=url(v.sourceUrl);}
 if(kind==='items'){v.includeInCalendar=v.includeInCalendar!==false;
  if(!['assignment','exam'].includes(v.kind))fail('VALIDATION_ERROR','事項類型不合法。');v.notes=text(v.notes,1000);v.evidenceText=text(v.evidenceText,160);
  v.date=v.date||null;v.dueTime=v.dueTime||null;v.endTime=v.endTime||null;
  if((v.date&&!validDate(v.date))||(v.dueTime&&!validTime(v.dueTime))||(v.endTime&&!validTime(v.endTime))||(!v.date&&(v.dueTime||v.endTime))||(v.endTime&&(v.kind!=='exam'||!v.dueTime||v.endTime<=v.dueTime)))fail('VALIDATION_ERROR','日期／時間無效，考試結束須晚於開始；時間必須有日期。');
  v.allDay=!!v.date&&!v.dueTime;v.dueAt=v.dueTime?`${v.date}T${v.dueTime}:00+08:00`:null;v.endAt=v.endTime?`${v.date}T${v.endTime}:00+08:00`:null;v.timezone='Asia/Taipei';
 }
 if(kind==='messages'){if(!['announcement','material'].includes(v.kind))fail('VALIDATION_ERROR','訊息類型不合法。');v.summary=text(v.summary,500);if(v.publishedAt&&Number.isNaN(Date.parse(v.publishedAt)))fail('VALIDATION_ERROR','發布時間無效。');}
 if(kind==='emailRules'){v.sender=text(v.sender,254).toLowerCase()||null;v.domain=text(v.domain,253).toLowerCase()||null;v.subjectKeywords=keywords(v.subjectKeywords,30,0);if(v.sender&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.sender))fail('VALIDATION_ERROR','寄件者格式無效。');if(v.domain&&!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(v.domain))fail('VALIDATION_ERROR','網域不含 @ 或萬用字元。');if(!v.sender&&!v.domain&&!v.subjectKeywords.length)fail('VALIDATION_ERROR','規則至少需要一個條件。');}
 if(kind==='fileRules'){const c=db.courses.find(x=>x.id===v.courseId&&!x.archived);if(!c||db.semesters.find(x=>x.id===c.semesterId)?.archived)fail('VALIDATION_ERROR','請選有效課程。');v.keywords=keywords(v.keywords,30,1);}
 return v;
}
export function keywords(input,max,min){const a=Array.isArray(input)?input:String(input||'').split(/[,，\n]/);const out=[...new Set(a.map(x=>x.trim()).filter(Boolean))];if(out.length<min||out.length>10||out.some(x=>x.length>max))fail('VALIDATION_ERROR','關鍵字需為最多 10 個，各 1 至 30 字。');return out;}
export function visible(db,x){const s=db.semesters.find(s=>s.id===x.semesterId);const c=db.courses.find(c=>c.id===x.courseId);return s&&!s.archived&&x.semesterId===db.preferences.activeSemesterId&&(!x.courseId||(c&&!c.archived));}
export function reminder(item,now=new Date()){
 if(item.status!=='open')return {label:'已完成',level:'quiet'};
 if(!item.date)return {label:'未排程',level:'quiet'};
 const date=today(now);
 if(!item.dueAt){if(item.date<date)return {label:item.kind==='exam'?'日期已過':'逾期',level:'danger'};if(item.date===date)return {label:'今日到期',level:'warn'};const tomorrow=today(new Date(now.getTime()+86400000));return {label:item.date===tomorrow?'明日到期':item.date,level:item.date===tomorrow?'warn':'quiet'};}
 const delta=Date.parse(item.dueAt)-now.getTime();if(delta<=0)return {label:item.kind==='exam'?(item.endAt&&Date.parse(item.endAt)<=now.getTime()?'已結束':'已開始'):'逾期',level:item.kind==='exam'?'quiet':'danger'};
 return delta<=7200000?{label:'2 小時內',level:'danger'}:delta<=86400000?{label:'24 小時內',level:'warn'}:{label:item.date,level:'quiet'};
}
export function evaluateEmailRules(rules,mails){return mails.map(m=>({...m,matches:rules.filter(r=>r.enabled&&(!r.sender||m.sender.toLowerCase()===r.sender.toLowerCase())&&(!r.domain||m.sender.split('@')[1].toLowerCase()===r.domain.toLowerCase())&&(!r.subjectKeywords.length||r.subjectKeywords.some(k=>m.subject.toLowerCase().includes(k.toLowerCase())))&&(r.sender||r.domain||r.subjectKeywords.length)).map(r=>r.id)}));}
export function fileType(name){const ext=name.includes('.')?name.split('.').pop().toLowerCase():'';return 'pdf doc docx ppt pptx xls xlsx txt md'.split(' ').includes(ext)?'文件':'jpg jpeg png gif webp svg'.split(' ').includes(ext)?'圖片':'zip 7z rar tar gz'.split(' ').includes(ext)?'壓縮':'其他';}
export function previewClassification(db,files,existing=[],overrides={}){const semester=db.semesters.find(x=>x.id===db.preferences.activeSemesterId&&!x.archived);const courses=db.courses.filter(c=>c.semesterId===semester?.id&&!c.archived);return files.map((name,index)=>{const matches=[...new Set(db.fileRules.filter(r=>r.enabled&&courses.some(c=>c.id===r.courseId)&&r.keywords.some(k=>name.toLowerCase().includes(k.toLowerCase()))).map(r=>r.courseId))];const chosen=Object.hasOwn(overrides,index)?overrides[index]:matches.length===1?matches[0]:null;const course=courses.find(c=>c.id===chosen);const invalid=/[<>:"/\\|?*\x00-\x1f]/.test(name)||/[. ]$/.test(name)||/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name);const safeSegment=s=>s.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/g,'_');const target=course?`${safeSegment(semester.name)}/${safeSegment(course.name)}/${fileType(name)}/${name}`:null;const conflict=target&&existing.some(x=>x.normalize('NFC').toLowerCase()===target.normalize('NFC').toLowerCase());return {name,index,courseId:course?.id||null,target,status:invalid?'檔名問題':!course?'待分類':conflict?'同名衝突':'可分類',reason:invalid?'Windows 不合法或保留名稱':Object.hasOwn(overrides,index)?'手動選擇課程':matches.length===1?'檔名符合課程關鍵字':matches.length>1?'符合多個課程，請選擇':'沒有符合課程的規則'};});}
export async function sourceKey(uid,semesterId,courseId,raw){const normalized=raw.normalize('NFKC').replace(/\r\n?/g,'\n').split('\n').map(s=>s.trim()).join('\n').trim();const bytes=new TextEncoder().encode(JSON.stringify([uid,semesterId,courseId||'',normalized]));const hash=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');}
