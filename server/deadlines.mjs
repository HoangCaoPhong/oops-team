// Display the organizer's clock. Only explicit offsets can drive an instant-based cutoff.
const hanoi = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
});
export const today = (now = Date.now()) => hanoi.format(now);
const dated = (c) =>
  c.deadlineSource &&
  c.deadline &&
  ['registration', 'entry'].includes(c.deadlineKind);
const instant = (value) =>
  /[+-]\d\d:\d\d$/.test(value) ? Date.parse(value) : NaN;

export function cutoff(c) {
  return dated(c) ? instant(c.deadline + 'T' + c.deadlineTime) : NaN;
}
export function registrationDay(c) {
  if (!dated(c)) return null;
  if (!c.deadlineTime) return c.deadline;
  const at = cutoff(c);
  return Number.isFinite(at) ? hanoi.format(at) : null;
}
// A participant-local deadline has no single UTC instant. Use the full civil
// offset range only to decide when everyone agrees. Never display these bounds.
function participantWindow(c) {
  if (
    c.registrationRule !== 'before-submission' ||
    !c.registrationSource ||
    !c.deadlineSource ||
    c.deadlineKind !== 'submission' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(c.submission)
  )
    return [];
  const first = Date.parse(c.submission + '+14:00');
  const last = Date.parse(c.submission + '-12:00');
  return Number.isFinite(first) && Number.isFinite(last) ? [first, last] : [];
}

export function registrationState(c, day = today(), now = Date.now()) {
  if (c.registrationRule === 'closed') return 'closed';
  if (c.registrationRule === 'before-submission') {
    const [first, last] = participantWindow(c);
    if (first === undefined) return 'unknown';
    // The end of the event cannot undo an established registration cutoff.
    if (day > hanoi.format(last)) return 'closed';
    if (c.status !== 'Open' || day < c.startDate || day > c.endDate)
      return 'unknown';
    if (day !== today(now)) return day < hanoi.format(first) ? 'open' : 'check';
    if (now < first) return 'open';
    return now < last ? 'check' : 'closed';
  }
  const last = registrationDay(c);
  if (!last) return 'unknown';
  // A date without a time zone never proves the form has closed.
  if (day >= last && !c.deadlineTime) return 'check';
  if (day > last || (day === last && now >= cutoff(c))) return 'closed';
  if (c.status !== 'Open' || (c.endDate < day && !c.deadlineTime))
    return 'unknown';
  return 'open';
}
export const registrationOpen = (c, day, now) =>
  registrationState(c, day, now) === 'open';

export const canCountDown = (c) =>
  registrationDay(c) !== null && registrationOpen(c);

export function statusAt(c, day = today()) {
  // A known instant can spill into the next Hanoi day (iF).
  if (registrationState(c, day) === 'open') return 'Open';
  if (c.endDate && c.endDate < day) return 'Completed';
  if (c.status === 'Open') return c.startDate > day ? 'Upcoming' : 'Ongoing';
  return c.status;
}

// A verified submission can be relevant to a topic without implying registration.
export function hasActiveDeadline(c, day, now = Date.now()) {
  return (
    (registrationDay(c) !== null && registrationOpen(c, day, now)) ||
    (c.status === 'Open' &&
      c.deadlineKind === 'submission' &&
      !!c.deadlineSource &&
      now < instant(c.submission))
  );
}

// Registration can be open even when there is no separate date to count down to.
export const isActiveCandidate = (c, day, now) =>
  registrationOpen(c, day, now) || hasActiveDeadline(c, day, now);

export function nextCutoff(items, now = Date.now()) {
  const midnight = Date.parse(today(now) + 'T00:00:00+07:00') + 86400000;
  return Math.min(
    midnight,
    ...items
      .flatMap((c) => [
        cutoff(c),
        instant(c.submission),
        ...participantWindow(c),
      ])
      .filter((t) => t > now),
  );
}

function display(iso, vi, before = false) {
  const [day, time] = iso.split('T');
  const date = day.split('-').reverse().join('/');
  if (!time) return date;
  const zone = time.slice(5);
  const clock =
    time.slice(0, 5) +
    (zone
      ? ' UTC' + zone
      : vi
        ? ' giờ địa phương của thí sinh'
        : ' participant’s local time');
  if (before) return (vi ? 'trước ' : 'before ') + clock + ' · ' + date;
  const at = instant(iso);
  if (!Number.isFinite(at) || hanoi.format(at) === day)
    return date + ' · ' + clock;
  const vn = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
    hourCycle: 'h23',
  }).format(at);
  return date + ' · ' + clock + ' (' + vn + ' VN)';
}

export function deadlineRows(c, lang, day, now) {
  const vi = lang === 'vi';
  const rows = [];
  if (!c.deadlineSource || c.deadlineKind === 'unverified')
    return [
      [vi ? 'Thời hạn' : 'Deadline', vi ? 'Chưa xác minh' : 'Unverified'],
    ];
  const entry = c.deadlineKind === 'entry';
  const state = registrationState(c, day, now);
  if (state === 'closed') {
    rows.push([
      vi ? 'Trạng thái' : 'Status',
      entry
        ? vi
          ? 'Đã đóng dự thi'
          : 'Entries closed'
        : vi
          ? 'Đã đóng đăng ký'
          : 'Registration closed',
    ]);
  } else if (
    c.registrationRule === 'before-submission' &&
    c.registrationSource
  ) {
    rows.push([
      vi ? 'Đăng ký' : 'Registration',
      (vi ? 'Trước hạn nộp bài' : 'Before the submission deadline') +
        (state === 'check'
          ? vi
            ? ' · Kiểm tra giờ địa phương'
            : ' · Check local time'
          : ''),
    ]);
  } else if (state === 'unknown' && !dated(c)) {
    rows.push([
      vi ? 'Đăng ký' : 'Registration',
      vi ? 'Chưa xác minh hạn riêng' : 'Separate deadline unverified',
    ]);
  }
  if (registrationDay(c)) {
    const label = entry
      ? vi
        ? 'Hạn dự thi'
        : 'Entry deadline'
      : vi
        ? 'Hạn đăng ký'
        : 'Registration deadline';
    const date = display(
      c.deadline + (c.deadlineTime ? 'T' + c.deadlineTime : ''),
      vi,
    );
    rows.push([
      label,
      date +
        (c.registrationRule === 'team-advisor'
          ? vi
            ? ' · Cố vấn đăng ký đội'
            : ' · Team advisors register teams'
          : '') +
        (state === 'check'
          ? vi
            ? ' · Kiểm tra giờ đóng'
            : ' · Check closing time'
          : ''),
    ]);
  }
  if (c.submission) {
    rows.push([
      vi ? 'Hạn nộp bài' : 'Submission deadline',
      display(c.submission, vi, c.submissionBefore),
    ]);
  }
  return rows;
}
