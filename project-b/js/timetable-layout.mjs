const MINUTE_HEIGHT = 100 / 60;

export function timetableLayout(sessions) {
  const minutes = value => {
    const [hour, minute] = value.split(':').map(Number);
    return hour * 60 + minute;
  };
  const firstHour = Math.min(9, ...sessions.map(session => Math.floor(minutes(session.startTime) / 60)));
  const lastHour = Math.max(17, ...sessions.map(session => Math.ceil(minutes(session.endTime) / 60)));
  const days = sessions.some(session => session.weekday > 5) ? 7 : 5;
  const positioned = [];

  for (let weekday = 1; weekday <= days; weekday++) {
    const day = sessions.filter(session => session.weekday === weekday)
      .sort((a, b) => minutes(a.startTime) - minutes(b.startTime) || minutes(a.endTime) - minutes(b.endTime));
    let group = [];
    let groupEnd = -1;
    const finishGroup = () => {
      if (!group.length) return;
      const lanes = Math.max(...group.map(entry => entry.lane)) + 1;
      for (const entry of group) positioned.push({
        ...entry.session,
        top: (minutes(entry.session.startTime) - firstHour * 60) * MINUTE_HEIGHT,
        height: (minutes(entry.session.endTime) - minutes(entry.session.startTime)) * MINUTE_HEIGHT,
        lane: entry.lane,
        lanes,
        overlap: lanes > 1,
      });
      group = [];
      groupEnd = -1;
    };
    for (const session of day) {
      const start = minutes(session.startTime);
      if (start >= groupEnd) finishGroup();
      const occupied = new Set(group.filter(entry => minutes(entry.session.endTime) > start).map(entry => entry.lane));
      let lane = 0;
      while (occupied.has(lane)) lane++;
      group.push({session, lane});
      groupEnd = Math.max(groupEnd, minutes(session.endTime));
    }
    finishGroup();
  }
  return {firstHour, lastHour, days, height: (lastHour - firstHour) * 100, sessions: positioned};
}
