// Shared by the browser and server. The snapshot has dates, not exact closing times.
const hanoi = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
});
export const today = () => hanoi.format(Date.now());
export function daysLeft(deadline) {
  if (!deadline) return null;
  const days = (Date.parse(deadline) - Date.parse(today())) / 86_400_000;
  return Number.isFinite(days) ? days : null;
}
// Dates are ISO calendar dates in Hanoi. Never infer an opening that the source did not confirm.
export function statusAt(c, day = today()) {
  if (c.endDate && c.endDate < day) return 'Completed';
  if (c.status === 'Open' && c.deadline && c.deadline < day)
    return c.startDate > day ? 'Upcoming' : 'Ongoing';
  return c.status;
}
export const registrationOpen = (c) => statusAt(c) === 'Open';

export function looksVietnamese(text) {
  return /[đĐ]|\p{M}/u.test(text.normalize('NFD'));
}

export const MAX_IDS = 8;
export const axes = ['audience', 'team', 'topic', 'deadline'];
const viNames = {
  'High School Student': 'học sinh',
  'University Student': 'sinh viên',
  'Graduate / Postgraduate': 'sau đại học',
  Professional: 'người đi làm',
};
const enNames = {
  'High School Student': 'high school students',
  'University Student': 'university students',
  'Graduate / Postgraduate': 'graduate or postgraduate students',
  Professional: 'professionals',
};
export const audienceLabel = (name, lang) =>
  (lang === 'vi' ? viNames : enNames)[name] ?? name;
const topics = {
  'Neuroscience & Cognition': 'Khoa học thần kinh & Nhận thức',
  'AI & Machine Learning': 'AI và học máy',
  'Software Development': 'Phát triển phần mềm',
  Product: 'Sản phẩm',
  'Business Development': 'Phát triển kinh doanh',
  'Graphic & UI Design': 'Thiết kế đồ hoạ và giao diện',
  'ESG & Green Business': 'ESG và kinh doanh xanh',
  'Renewable Energy': 'Năng lượng tái tạo',
  'Climate Tech': 'Công nghệ khí hậu',
  'Circular Economy': 'Kinh tế tuần hoàn',
  'International Relations': 'Quan hệ quốc tế',
  'Public Policy': 'Chính sách công',
  'Sociology & Social Studies': 'Xã hội học và nghiên cứu xã hội',
  'Law & Legal': 'Luật và pháp lý',
  Consulting: 'Tư vấn',
  'Management Trainee': 'Quản trị viên tập sự',
  Marketing: 'Tiếp thị',
};
export const topicLabel = (name, lang) =>
  lang === 'vi' ? (topics[name] ?? name) : name;
export function teamLabel({ teamMin: min, teamMax: max }, lang) {
  const vi = lang === 'vi';
  if (max == null) return vi ? 'Chưa rõ quy mô đội' : 'Team size unconfirmed';
  if (max === 1) return vi ? 'Cá nhân' : 'Solo';
  const n = min === max ? min : min + '–' + max;
  if (min === 1)
    return vi
      ? 'Cá nhân hoặc đội tối đa ' + max + ' người'
      : 'Solo or up to ' + max + ' people';
  return vi ? 'Đội ' + n + ' người' : 'Teams of ' + n;
}

function registration(c, vi) {
  if (!registrationOpen(c))
    return vi ? 'Không nhận đăng ký' : 'Registration not open';
  if (!c.deadline) return vi ? 'Chưa rõ hạn' : 'No deadline listed';
  return (
    (vi ? 'Hạn đăng ký ' : 'Apply by ') +
    c.deadline.split('-').reverse().join('/')
  );
}

const shortNames = {
  'dao-canh-trai-dat-2026': 'Đôi Cánh Của Trái Đất',
  'acsl-2026-2027': 'ACSL',
  'animayo-2027-poster': 'Animayo',
  'mit-50k-vietnam': 'MIT $50K Vietnam',
  'hir-writing-2026': 'HIR Academic Writing',
  'earth-prize-2027': 'The Earth Prize',
  'diamond-challenge-2026-2027': 'Diamond Challenge',
  'if-design-student-award-2027': 'iF Design',
  'blue-ocean-2027': 'Blue Ocean',
  'factorz-tai-xinh-bo-mach': 'Tái xinh bo mạch',
};
const shortName = (c) => shortNames[c.id] ?? c.title;

function comparison(c, axis, lang, fullTopics = false) {
  const vi = lang === 'vi';
  const name = shortName(c);
  const labels = c.openTo.map((x) => audienceLabel(x, lang));
  const audience = new Intl.ListFormat(vi ? 'vi' : 'en').format(labels);
  if (axis === 'team') {
    if (c.teamMax == null)
      return (
        name +
        (vi ? ' chưa xác nhận quy mô đội.' : ' has no confirmed team size.')
      );
    if (c.teamMax === 1)
      return (
        name + (vi ? ' chỉ nhận bài cá nhân.' : ' is for individuals only.')
      );
    if (c.teamMin === 1)
      return (
        name +
        (vi
          ? ' cho phép thi cá nhân hoặc theo đội tối đa ' +
            c.teamMax +
            ' người.'
          : ' accepts individuals and teams of up to ' + c.teamMax + '.')
      );
    return (
      name +
      (vi ? ' yêu cầu ' : ' requires ') +
      teamLabel(c, lang).toLowerCase() +
      '.'
    );
  }
  if (axis === 'deadline') {
    if (!registrationOpen(c))
      return (
        name +
        (vi ? ' hiện không nhận đăng ký.' : ' is not accepting registrations.')
      );
    if (c.deadline)
      return (
        name +
        (vi ? ' có hạn đăng ký ngày ' : ' has a registration deadline of ') +
        c.deadline.split('-').reverse().join('/') +
        '.'
      );
  }
  if (axis === 'topic' && c.categories.length) {
    const labels = c.categories
      .slice(0, fullTopics ? c.categories.length : 2)
      .map((x) => {
        const label = topicLabel(x, lang);
        return vi && !/^(AI|ESG)/.test(label) ? label.toLowerCase() : label;
      });
    const topic = new Intl.ListFormat(vi ? 'vi' : 'en').format(labels);
    return name + (vi ? ' có chủ đề ' : ' covers ') + topic + '.';
  }
  return name + (vi ? ' dành cho ' : ' is for ') + audience + '.';
}

// The model selects the order and the comparison axis. Every factual claim is rendered from a source record.
export function describePlan(selected, axis, lang) {
  const vi = lang === 'vi';
  const pair = selected.slice(0, 2);
  const key = {
    topic: (c) => c.categories.join(),
    audience: (c) => [...c.openTo].sort().join(),
    team: (c) => teamLabel(c, lang),
    deadline: (c) => c.deadline,
  };
  const distinct = (field) =>
    pair.length === 1 || key[field](pair[0]) !== key[field](pair[1]);
  const focus =
    [axis, 'team', 'audience', 'topic', 'deadline'].find(distinct) ?? axis;
  return {
    summary: pair
      .map((c) => comparison(c, focus, lang, pair.length === 1))
      .join(' '),
    picks: selected.map((c) => ({
      id: c.id,
      reason: [
        ...(focus === 'audience'
          ? []
          : [c.openTo.map((x) => audienceLabel(x, lang)).join(', ')]),
        ...(focus === 'team' ? [] : [teamLabel(c, lang)]),
        registration(c, vi),
      ].join(' · '),
    })),
    tips: [],
  };
}

export function mockOverview(_query, items, lang, total = items.length) {
  const vi = lang === 'vi';
  if (!items.length)
    return {
      summary: vi ? 'Chưa có kết quả phù hợp.' : 'No matching competitions.',
      picks: [],
      tips: [],
    };
  const open = items.filter(registrationOpen);
  const selected = (open.length ? open : items).slice(0, 3);
  const answer = describePlan(selected, 'audience', lang);
  if (items.length === 1) {
    answer.summary = comparison(
      items[0],
      open.length ? 'audience' : 'deadline',
      lang,
    );
    return answer;
  }
  const range = total > items.length ? ' kết quả đầu' : ' kết quả';
  const nearest = open
    .filter((c) => c.deadline)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  answer.summary = vi
    ? 'Trong ' +
      items.length +
      range +
      ', có ' +
      open.length +
      ' cuộc thi đang nhận đăng ký.'
    : open.length +
      ' of ' +
      (total > items.length ? 'the top ' : 'the ') +
      items.length +
      ' matches' +
      (open.length === 1 ? ' is' : ' are') +
      ' accepting registrations.';
  if (nearest) answer.summary += ' ' + comparison(nearest, 'deadline', lang);
  return answer;
}
