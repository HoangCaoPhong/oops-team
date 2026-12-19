import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Medal, Search, Trophy } from 'lucide-react';
import Avatar from '../../components/Avatar';
import { useT } from '../../lib/i18n';

const team = [
  {
    name: 'Huệ',
    vi: 'Khảo sát và tiêu chí O-Rank',
    en: 'Surveys and O-Rank criteria',
  },
  { name: 'Sơn', vi: 'Tìm kiếm và hồ sơ', en: 'Search and profiles' },
  {
    name: 'Phong',
    vi: 'Bản đồ và chi tiết cuộc thi',
    en: 'Map and competition details',
  },
];

export default function About() {
  const { lang, t } = useT();
  const vi = lang === 'vi';
  const pageTitle = t('aboutPage') + ' · OOPS! · Hack@Hustly 2026';
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const previous = document.title;
    document.title = pageTitle;
    return () => {
      document.title = previous;
    };
  }, [pageTitle]);

  const features = [
    {
      Icon: Search,
      color: 'text-sky-300',
      title: vi ? 'Ai có thể tham gia?' : 'Who can enter?',
      body: vi
        ? 'Tìm “khởi nghiệp”, rồi chọn hai bộ lọc “Đang mở” và “Học sinh THPT”. Kiểm tra thể lệ và hạn đăng ký tại nguồn.'
        : 'Search for “startup”, then select the “Open” and “High School Student” filters. Check the rules and registration deadline at the linked source.',
      to: vi ? '/?q=khởi+nghiệp' : '/?q=startup',
      action: vi ? 'Thử tìm cuộc thi khởi nghiệp' : 'Find startup competitions',
    },
    {
      Icon: Trophy,
      color: 'text-amber-300',
      title: vi ? 'Mùa thi được đánh giá ra sao?' : 'How is each season rated?',
      body: vi
        ? 'So sánh hạng O-Rank và điểm chuyên gia theo mùa thi. Cột “Người tham gia” hiển thị điểm trung bình của các đánh giá mẫu đã duyệt.'
        : 'Compare O-Rank tiers and expert scores by season. The “Participants” column shows the average of approved sample ratings.',
      to: '/leaderboard/contests?by=o-rank',
      action: vi ? 'So sánh các mùa thi' : 'Compare seasons',
    },
    {
      Icon: Medal,
      color: 'text-violet-300',
      title: vi ? 'Thi xong, lưu kết quả ở đâu?' : 'Where do my results go?',
      body: vi
        ? 'Lưu thành tích vào hồ sơ, chọn tệp minh chứng mẫu rồi bấm “Duyệt thử” để xem điểm O-Rank được tính.'
        : 'Save a result to your profile, select a sample evidence file, then choose “Simulate approval” to see your O-Rank points.',
      to: '/me?tab=achievements',
      action: vi ? 'Mở mục Thành tích' : 'Open achievements',
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8 pt-5 sm:space-y-10 sm:pt-8">
      <div className="profile-cover rounded-2xl px-5 py-6 sm:p-8">
        <p className="text-sm font-medium text-sky-200">Hack@Hustly 2026</p>
        <h1
          ref={heading}
          tabIndex={-1}
          className="mt-2 w-fit text-4xl font-bold tracking-tight focus-visible:outline-hidden! sm:text-5xl"
        >
          OOPS!
        </h1>
        <p className="mt-3 max-w-xl text-pretty leading-6 text-white/85">
          {vi
            ? 'Chúng mình làm bản thử nghiệm này để giúp bạn chọn cuộc thi phù hợp và ghi lại thành tích sau mỗi mùa.'
            : 'We built this prototype to help you choose a competition and keep track of your results after each season.'}
        </p>
      </div>

      <section aria-labelledby="about-us">
        <h2
          id="about-us"
          className="scroll-mt-20 text-xl font-bold sm:text-2xl"
        >
          {vi ? 'Về chúng mình' : 'About Us'}
        </h2>
        <ul className="card mt-4 grid divide-y divide-white/10 md:grid-cols-3 md:divide-x md:divide-y-0">
          {team.map((member) => (
            <li
              key={member.name}
              className="flex items-center gap-4 p-4 lg:p-6"
            >
              <Avatar name={member.name} size={52} />
              <div>
                <p className="font-semibold">{member.name}</p>
                <p className="mt-1 text-sm text-white/70">{member[lang]}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="about-project">
        <h2
          id="about-project"
          className="scroll-mt-20 text-xl font-bold sm:text-2xl"
        >
          {vi ? 'Về dự án' : 'About the Project'}
        </h2>
        <p className="mt-2 max-w-3xl text-pretty leading-6 text-white/75">
          {vi
            ? 'OOPS! giữ cách tìm theo từ khoá và bộ lọc của Hustly. Nhóm thử đưa điều kiện dự thi lên đầu trang kết quả để bạn có thể so sánh các lựa chọn trước khi mở từng thể lệ.'
            : 'OOPS! keeps Hustly’s keyword search and filters. Our prototype puts eligibility details above the results so you can compare options before opening the full rules.'}
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {features.map(({ Icon, color, title, body, to, action }) => (
            <div key={to} className="card flex flex-col items-start p-5">
              <Icon size={24} className={color} aria-hidden="true" />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-2 mb-4 text-sm leading-6 text-white/70">
                {body}
              </p>
              <Link
                to={to}
                className="mt-auto inline-flex min-h-10 items-center gap-2 text-sm font-medium text-brand hover:underline"
              >
                {action}
                <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm leading-6 text-white/65">
          {vi
            ? 'Bản thử nghiệm dùng một số mùa thi giả lập và điểm đánh giá minh hoạ. Thành tích bạn thêm chỉ lưu trên trình duyệt này.'
            : 'The prototype includes sample seasons, reviews and scores. Results you add stay in this browser.'}
        </p>
      </section>
    </div>
  );
}
