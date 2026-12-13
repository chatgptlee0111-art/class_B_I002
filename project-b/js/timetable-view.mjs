import {timetableLayout} from './timetable-layout.mjs';

export function renderTimetable({db, includeArchive, visible, title, btn, badge, empty, esc, courseName, activeSemester}) {
  const courses = db.courses.filter(course => (includeArchive || !course.archived) && course.semesterId === db.preferences.activeSemesterId);
  const rows = db.classSessions.filter(session => !session.deletedAt && visible(db, session));
  const layout = timetableLayout(rows);
  const dayNames = '一二三四五六日';
  const headers = Array.from({length: layout.days}, (_, index) => "<div class='timeline-day-heading'>週" + dayNames[index] + "</div>").join('');
  const marks = Array.from({length: layout.lastHour - layout.firstHour + 1}, (_, index) => {
    const hour = layout.firstHour + index;
    return "<span class='timeline-hour' style='top:" + (index * 100) + "px'>" + String(hour).padStart(2, '0') + ":00</span>";
  }).join('');
  const tracks = Array.from({length: layout.days}, (_, index) => {
    const day = index + 1;
    const cards = layout.sessions.filter(session => session.weekday === day).map(session => {
      const course = db.courses.find(entry => entry.id === session.courseId);
      const width = 100 / session.lanes;
      const left = width * session.lane;
      const position = "--course:" + esc(course?.color || '#176b61') +
        ";top:" + session.top.toFixed(2) + "px;height:" + session.height.toFixed(2) +
        "px;left:" + left.toFixed(3) + "%;width:" + width.toFixed(3) + "%";
      return "<article class='timeline-lesson" + (session.overlap ? " is-overlap" : "") +
        "' style='" + position + "' aria-label='週" + dayNames[index] + " " +
        esc(session.startTime + " 至 " + session.endTime + " " + courseName(session.courseId)) + "'>" +
        "<small>" + esc(session.startTime + "–" + session.endTime) + "</small>" +
        "<strong title='" + esc(courseName(session.courseId)) + "'>" + esc(courseName(session.courseId)) + "</strong>" +
        "<span class='timeline-room'>" + esc(session.room || '未設教室') + "</span>" +
        (session.overlap ? badge('時段重疊', 'warn') : '') +
        "<div class='timeline-actions'>" +
        btn('編輯', 'edit', "data-kind='classSessions' data-id='" + esc(session.id) + "'", 'text-button') +
        btn('刪除', 'delete', "data-kind='classSessions' data-id='" + esc(session.id) + "'", 'text-button') +
        "</div></article>";
    }).join('');
    return "<div class='timeline-day' style='height:" + layout.height + "px' aria-label='週" + dayNames[index] + "'>" + cards + "</div>";
  }).join('');
  const board = "<div class='timetable-scroll' tabindex='0' aria-label='每週課表，可左右捲動'>" +
    "<div class='timetable-board' style='--day-count:" + layout.days + ";min-width:" + (68 + layout.days * 164) + "px'>" +
    "<div class='timeline-corner'>時間</div>" + headers +
    "<div class='timeline-axis' style='height:" + layout.height + "px' aria-hidden='true'>" + marks + "</div>" +
    tracks + "</div></div>";
  const courseList = courses.length ? courses.map(course =>
    "<div class='course-row'><span class='color-dot' style='background:" + esc(course.color) +
    "'></span><div><strong>" + esc(course.name) + "</strong><p>" +
    esc(course.teacher || '未設定授課教師') + "</p></div>" +
    (course.archived ? badge('已封存') : '') +
    "<div class='row-actions'>" +
    btn('編輯', 'edit', "data-kind='courses' data-id='" + esc(course.id) + "'", 'text-button') +
    btn(course.archived ? '重新啟用' : '封存', 'archive', "data-kind='courses' data-id='" + esc(course.id) + "'", 'text-button') +
    "</div></div>"
  ).join('') : empty('尚未建立課程', '先新增課程，再加入每週時段。');
  return title('WEEKLY RHYTHM', '每一週，都有自己的節奏',
    '固定課表與課程資料；重疊時段會提醒，不會自動改課。',
    btn('新增課程', 'new', "data-kind='courses'") +
    btn('＋ 新增時段', 'new', "data-kind='classSessions'", 'primary')) +
    "<section class='card timetable-card'><div class='card-heading'><h2>" +
    esc(activeSemester()?.name || '請先選擇學期') +
    "</h2><label class='inline'><input id='include-archive' type='checkbox' " +
    (includeArchive ? 'checked' : '') + ">顯示封存課程</label></div>" +
    board + "</section><section class='card'><h2>課程資料</h2>" + courseList + "</section>";
}
