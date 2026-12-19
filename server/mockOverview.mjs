// Shared by the browser and server. Preserve the source's clock and deadline type.
import { hasTopicEvidence } from './related.mjs';
import {
  today,
  registrationOpen,
  registrationState,
  registrationDay,
  deadlineRows,
  isActiveCandidate,
} from './deadlines.mjs';
export { today, registrationOpen, statusAt } from './deadlines.mjs';
export function daysLeft(deadline) {
  if (!deadline) return null;
  const days = (Date.parse(deadline) - Date.parse(today())) / 86_400_000;
  return Number.isFinite(days) ? days : null;
}
export function looksVietnamese(text) {
  return /[đĐ]|\p{M}/u.test(text.normalize('NFD'));
}

export const MAX_IDS = 8;
export const axes = ['audience', 'team', 'topic', 'deadline'];
const viNames = {
  'High School Student': 'học sinh THPT',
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

export function sourceHost(c) {
  try {
    const url = new URL(c.deadlineSource);
    if (url.protocol === 'https:' && !url.username && !url.password)
      return url.hostname.replace(/^www\./, '');
  } catch {
    // A listing may be present in Search without a usable source.
  }
  return '';
}

export function canSuggest(c, query, related, day, now) {
  return (
    !!sourceHost(c) &&
    isActiveCandidate(c, day, now) &&
    (!related || hasTopicEvidence(query, c))
  );
}

function deadlineText(c, lang, day, now) {
  return deadlineRows(c, lang, day, now)
    .map(([label, value]) => label + ' ' + value)
    .join(' · ');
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

function audience(c, lang) {
  return new Intl.ListFormat(lang).format(
    c.openTo.map((x) => audienceLabel(x, lang)),
  );
}

// Prefer a literal matching tag, then a related topic. Only display labels from this record.
function topicsFor(c, query, lang) {
  const words = query.toLowerCase().split(/[^\p{L}\d]+/u);
  const priority = (label) => {
    const names = [label, topicLabel(label, 'vi')].join(' ').toLowerCase();
    if (
      names
        .split(/[^\p{L}\d]+/u)
        .some((word) => word.length > 1 && words.includes(word))
    )
      return 2;
    return hasTopicEvidence(query, { type: label, categories: [], title: '' })
      ? 1
      : 0;
  };
  const labels = [...c.categories]
    .sort((a, b) => priority(b) - priority(a))
    .map((x) => topicLabel(x, lang));
  if (
    c.type === 'Pitch / Startup' &&
    /\b(?:khởi nghiệp|khoi nghiep|pitch|startup)\b/i.test(query)
  )
    labels.unshift(lang === 'vi' ? 'Khởi nghiệp' : c.type);
  return labels;
}

function compareChoices(selected, axis, lang, day, now) {
  const vi = lang === 'vi';
  const [first] = selected;
  const name = shortName(first);
  if (!isActiveCandidate(first, day, now)) {
    const reference =
      registrationState(first, day, now) === 'closed'
        ? vi
          ? first.deadlineKind === 'entry'
            ? 'Chỉ xem để tham khảo.'
            : 'Hiện không nhận đăng ký. Chỉ xem để tham khảo.'
          : 'For reference only.'
        : vi
          ? 'Hãy kiểm tra thời hạn tại nguồn.'
          : 'Check the deadline at the source.';
    return (
      name + ' · ' + deadlineText(first, lang, day, now) + '. ' + reference
    );
  }
  if (selected.length === 1 && axis === 'deadline')
    return name + ' · ' + deadlineText(first, lang, day, now) + '.';
  if (selected.length === 1) {
    const who = audience(first, lang);
    const format = teamLabel(first, lang).toLowerCase();
    if (first.teamMax == null)
      return vi
        ? `${name} dành cho ${who}. Hãy kiểm tra quy mô đội tại nguồn.`
        : `${name} is for ${who}. Check team size at the source.`;
    return vi
      ? `${name} dành cho ${who}, thi theo hình thức ${format}.`
      : `${name} is for ${who}. Entry format: ${format}.`;
  }
  const list = new Intl.ListFormat(lang);
  const solo = selected.filter((c) => c.teamMax != null && c.teamMin === 1);
  const team = selected.find((c) => c.teamMax != null && c.teamMin > 1);
  const nearest = selected
    .filter((c) => registrationDay(c) && registrationOpen(c, day, now))
    .sort((a, b) => registrationDay(a).localeCompare(registrationDay(b)))[0];
  const differentAudience = selected.find(
    (c) => [...c.openTo].sort().join() !== [...first.openTo].sort().join(),
  );
  const differentTopic = selected.find((c) =>
    c.categories.some((x) => !first.categories.includes(x)),
  );
  for (const focus of [axis, 'team', 'audience', 'deadline', 'topic']) {
    if (focus === 'team' && solo.length && team) {
      const choices = list.format(solo.map(shortName));
      const shared =
        !differentAudience && first.openTo.length
          ? vi
            ? `Cả ${selected.length} cuộc thi đều dành cho ${audience(first, lang)}. `
            : `${selected.length === 2 ? 'Both' : 'All three'} listings are for ${audience(first, lang)}. `
          : '';
      return (
        shared +
        (vi
          ? `${choices} nhận bài thi cá nhân. ${shortName(team)} yêu cầu ${teamLabel(team, lang).toLowerCase()}.`
          : `Solo entry is available for ${choices}. ${shortName(team)} requires ${teamLabel(team, lang).toLowerCase()}.`)
      );
    }
    if (focus === 'audience' && differentAudience) {
      return vi
        ? `${name} dành cho ${audience(first, lang)}. ${shortName(differentAudience)} dành cho ${audience(differentAudience, lang)}.`
        : `${name} is for ${audience(first, lang)}. ${shortName(differentAudience)} is for ${audience(differentAudience, lang)}.`;
    }
    if (focus === 'deadline' && nearest) {
      return (
        shortName(nearest) + ' · ' + deadlineText(nearest, lang, day, now) + '.'
      );
    }
    if (focus === 'topic' && differentTopic) {
      const unique = differentTopic.categories.find(
        (x) => !first.categories.includes(x),
      );
      const topic = topicLabel(unique, lang);
      return vi
        ? `Nếu quan tâm đến ${topic}, hãy xem ${shortName(differentTopic)}. ${name} không liệt kê chủ đề này.`
        : `For ${topic}, see ${shortName(differentTopic)}. ${name} does not list this topic.`;
    }
  }
  return vi
    ? 'Hãy đối chiếu đối tượng dự thi và quy mô đội trước khi đăng ký.'
    : 'Compare eligibility and team size before registering.';
}

// Only the order and comparison axis come from the model, never prose, links or scores.
export function describePlan(
  selected,
  axis,
  lang,
  query,
  asOf = today(),
  now = Date.now(),
) {
  return {
    asOf,
    summary: compareChoices(selected, axis, lang, asOf, now),
    picks: selected.map((c) => {
      const labels = topicsFor(c, query, lang);
      const topic = labels
        .slice(0, selected.length === 1 ? labels.length : 2)
        .join(', ');
      return {
        id: c.id,
        reason: [
          topic || c.type,
          audience(c, lang),
          teamLabel(c, lang),
          deadlineText(c, lang, asOf, now),
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }),
    tips: [],
  };
}

export function ideaMiss(total, lang) {
  const count = total > MAX_IDS ? `${MAX_IDS}/${total}` : String(total);
  if (lang === 'vi')
    return `Chưa tìm được gợi ý theo ý tưởng trong ${count} kết quả đã xét.`;
  return `No suggestion for this idea among the ${count} ${total === 1 ? 'result' : 'results'} checked.`;
}

export function mockOverview(
  query,
  items,
  lang,
  asOf = today(),
  now = Date.now(),
  total = items.length,
  picks,
) {
  const vi = lang === 'vi';
  const sourced = items.filter(sourceHost);
  if (!sourced.length)
    return {
      asOf,
      summary: items.length
        ? vi
          ? 'Chưa có nguồn để đối chiếu các kết quả này.'
          : 'No sources available for these results.'
        : vi
          ? 'Chưa có kết quả phù hợp.'
          : 'No matching competitions.',
      picks: [],
      tips: [],
    };
  // Restrict the cards to the validated selection, but count the whole request.
  const candidates = picks?.length ? picks : sourced;
  const active = candidates.filter((c) => isActiveCandidate(c, asOf, now));
  const selected = (active.length ? active : candidates).slice(0, 3);
  const answer = describePlan(selected, 'team', lang, query, asOf, now);
  if (sourced.length === 1) return answer;
  const open = sourced.filter((c) => registrationOpen(c, asOf, now));
  const nearest = open
    .filter((c) => selected.includes(c) && registrationDay(c))
    .sort((a, b) => registrationDay(a).localeCompare(registrationDay(b)))[0];
  if (!nearest && sourced.length <= 3) return answer;
  const limited = total > sourced.length;
  const n = sourced.length;
  const count = vi
    ? `Trong ${n} kết quả có nguồn${limited ? ' được chọn' : ''}, có ${open.length} cuộc thi đã xác nhận đang mở đăng ký hoặc dự thi.`
    : `${open.length} of the ${n} ${limited ? 'selected ' : ''}matches with deadline sources ${open.length === 1 ? 'is' : 'are'} confirmed open for registration or entry.`;
  answer.summary = nearest
    ? count +
      ' ' +
      shortName(nearest) +
      ' · ' +
      deadlineText(nearest, lang, asOf, now) +
      '.'
    : count + ' ' + answer.summary;
  return answer;
}
