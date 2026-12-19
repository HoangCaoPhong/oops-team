import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Clock,
  ExternalLink,
  GitBranch,
  Layers,
  Mic,
  Presentation,
  Rocket,
  Search,
  Speech,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../../lib/store';
import { fold } from '../../lib/format';
import hero from './study-hero.webp';
import { courses, lessonKey, topics } from './courses';
import { checkedAt, codeLearnCourses } from './codelearn';
import './study.css';

const icons: Record<string, typeof Mic> = {
  pitching: Mic,
  presentation: Presentation,
  'ci-cd': GitBranch,
  deploy: Rocket,
  mvp: Layers,
  'judge-qa': Speech,
};

const filters = [
  'all',
  'pitch',
  'build',
  'product',
  'paid',
  'started',
] as const;

export default function Study() {
  const lang = useStore((s) => s.lang);
  const completed = useStore((s) => s.completedLessons);
  const quizAnswers = useStore((s) => s.quizAnswers);
  const vi = lang === 'vi';
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  const query = params.get('q') ?? '';
  const filter =
    filters.find((value) => value === params.get('topic')) ?? 'all';
  const terms = fold(query).match(/[a-z0-9]+/g) ?? [];
  const matchesQuery = (text: string) => {
    const normalized = fold(text).replace(/[^a-z0-9]+/g, ' ');
    return terms.every((term) => normalized.includes(term));
  };
  const replaceFilters = (next: URLSearchParams) =>
    navigate({ search: next.toString(), hash }, { replace: true });
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    return replaceFilters(next);
  };

  const visible = courses
    .map((course) => ({
      course,
      done: course.lessons.filter((lesson) =>
        completed.includes(lessonKey(course.id, lesson.id)),
      ).length,
      quizDone: Boolean(quizAnswers[course.id]?.length),
    }))
    .filter(({ course, done, quizDone }) => {
      const copy = [
        course.title[lang],
        course.summary[lang],
        topics[course.topic][lang],
        'miễn phí free',
        course.id,
        course.id.replaceAll('-', ''),
      ].join(' ');
      return (
        matchesQuery(copy) &&
        (filter === 'all' ||
          filter === course.topic ||
          (filter === 'started' && (done > 0 || quizDone)))
      );
    });
  const paid = codeLearnCourses.filter(
    ({ title }) =>
      (filter === 'all' || filter === 'paid' || filter === 'build') &&
      matchesQuery(`CodeLearn ${title} trả phí paid ${topics.build[lang]}`),
  );
  const count = visible.length + paid.length;

  return (
    <div className="study">
      <section className="study-hero">
        <img
          className="study-hero-photo"
          src={hero}
          width="1100"
          height="733"
          alt=""
          fetchPriority="high"
        />
        <div className="study-hero-copy">
          <span className="study-kicker">
            <BookOpen size={16} /> Hustly Study
          </span>
          <h1>{vi ? 'Sẵn sàng cho hackathon.' : 'Get hackathon ready.'}</h1>
          <p>
            {vi
              ? 'Từ ý tưởng đến sân khấu. Tập pitch, dựng demo và đưa sản phẩm lên môi trường chạy thật cùng đội.'
              : 'From idea to the stage. Practice your pitch, build your demo, and ship a working product with your team.'}
          </p>
          <Link
            className="study-primary"
            to={{ search, hash: '#study-catalog' }}
          >
            {vi ? 'Khám phá khóa học' : 'Explore courses'}{' '}
            <ArrowDown size={17} />
          </Link>
        </div>
      </section>

      <section
        id="study-catalog"
        className="study-catalog"
        aria-labelledby="study-catalog-title"
      >
        <div className="study-catalog-heading">
          <div>
            <h2 id="study-catalog-title">
              {vi ? 'Khóa học thực hành' : 'Hands-on courses'}
            </h2>
            <p>
              {vi
                ? 'Chọn kỹ năng đội bạn cần cho cuộc thi tiếp theo.'
                : 'Pick the skill your team needs for its next competition.'}
            </p>
          </div>
          <label className="study-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => update('q', e.target.value)}
              aria-label={vi ? 'Tìm khóa học' : 'Search courses'}
              placeholder={vi ? 'Tìm khóa học…' : 'Search courses…'}
            />
          </label>
        </div>
        <div
          className="study-filters"
          role="group"
          aria-label={vi ? 'Lọc khóa học' : 'Filter courses'}
        >
          {filters.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => update('topic', value === 'all' ? '' : value)}
            >
              {value === 'all'
                ? vi
                  ? 'Tất cả'
                  : 'All courses'
                : value === 'paid'
                  ? vi
                    ? 'Trả phí'
                    : 'Paid'
                  : value === 'started'
                    ? vi
                      ? 'Tiến độ của tôi'
                      : 'My progress'
                    : topics[value][lang]}
            </button>
          ))}
        </div>
        <p className="study-count" role="status">
          {vi
            ? `${count} khóa học`
            : `${count} ${count === 1 ? 'course' : 'courses'}`}
        </p>
        {count === 0 && (
          <div className="study-empty">
            <p>
              {filter === 'started' && !query.trim()
                ? vi
                  ? 'Hoàn thành một bài học hoặc nộp bài test để xem tiến độ tại đây.'
                  : 'Complete a lesson or submit a quiz to see your progress here.'
                : vi
                  ? 'Không tìm thấy khóa học phù hợp.'
                  : 'No matching courses.'}
            </p>
            <button
              className="study-text-link"
              type="button"
              onClick={() => replaceFilters(new URLSearchParams())}
            >
              {vi ? 'Xem tất cả khóa học' : 'View all courses'}
            </button>
          </div>
        )}
        {visible.length > 0 && (
          <div className="study-grid">
            {visible.map(({ course, done, quizDone }) => {
              const Icon = icons[course.id];
              const total = course.lessons.length;
              const minutes = course.lessons.reduce(
                (sum, lesson) => sum + lesson.minutes,
                0,
              );
              return (
                <article
                  className={`study-card study-${course.topic}`}
                  key={course.id}
                >
                  <div className="study-card-icon">
                    <Icon size={25} aria-hidden="true" />
                  </div>
                  <p className="study-topic">
                    {topics[course.topic][lang]} · {vi ? 'Miễn phí' : 'Free'}
                  </p>
                  <h3>
                    <Link to={`/study/${course.id}`}>{course.title[lang]}</Link>
                  </h3>
                  <p className="study-description">{course.summary[lang]}</p>
                  <div className="study-card-meta">
                    <span>
                      <BookOpen size={15} aria-hidden="true" /> {total}{' '}
                      {vi ? 'bài + test' : 'lessons + quiz'}
                    </span>
                    <span>
                      <Clock size={15} aria-hidden="true" /> {minutes}{' '}
                      {vi ? 'phút' : 'min'}
                    </span>
                    <ArrowRight
                      className="study-card-arrow"
                      size={19}
                      aria-hidden="true"
                    />
                  </div>
                  {(done > 0 || quizDone) && (
                    <>
                      <span className="study-card-meter" aria-hidden="true">
                        <span
                          style={{
                            width: `${(100 * (done + Number(quizDone))) / (total + 1)}%`,
                          }}
                        />
                      </span>
                      <p className="study-card-progress">
                        {done}/{total}{' '}
                        {vi ? 'bài đã hoàn thành' : 'lessons complete'}
                        {quizDone &&
                          (vi ? ' · Đã nộp test' : ' · Quiz submitted')}
                      </p>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
        {paid.length > 0 && (
          <section className="study-paid" aria-labelledby="study-paid-title">
            <h2 id="study-paid-title">
              {vi ? 'Khóa học trả phí' : 'Paid courses'}
            </h2>
            <p className="study-description">
              {vi
                ? 'Giá tham khảo ghi nhận vào '
                : 'Reference prices checked on '}
              <time dateTime={checkedAt}>
                {new Date(checkedAt).toLocaleString(vi ? 'vi-VN' : 'en-GB', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                (UTC+7)
              </time>
              {vi
                ? '. Xem giá hiện tại và đăng ký trực tiếp trên CodeLearn.'
                : '. Check current prices and enroll directly on CodeLearn.'}
            </p>
            <div className="study-grid">
              {paid.map(({ title, url, priceVnd }) => (
                <article className="study-card" key={url}>
                  <p className="study-topic">
                    {vi ? 'Nhà cung cấp' : 'Provider'} · CodeLearn
                  </p>
                  <h3>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      <span lang="vi">{title}</span>
                      <span className="sr-only">
                        {vi
                          ? ' trên CodeLearn (mở tab mới)'
                          : ' on CodeLearn (opens in a new tab)'}
                      </span>
                    </a>
                  </h3>
                  <div className="study-card-meta">
                    <div>
                      {vi ? 'Giá tham khảo' : 'Reference price'}
                      <strong>
                        {priceVnd.toLocaleString(vi ? 'vi-VN' : 'en-US')} ₫
                      </strong>
                    </div>
                    <span>
                      {vi ? 'Xem trên CodeLearn' : 'View on CodeLearn'}
                      <ExternalLink size={15} aria-hidden="true" />
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </section>

      <aside className="study-mentor">
        <div>
          <h2>
            {vi
              ? 'Cần góp ý trước ngày thi?'
              : 'Want feedback before competition day?'}
          </h2>
          <p>
            {vi
              ? 'Mang pitch deck hoặc demo của đội đến một buổi trao đổi với mentor.'
              : 'Bring your team’s pitch deck or demo to a mentor session.'}
          </p>
        </div>
        <a
          className="study-secondary"
          href="https://unstop.com/find-a-mentor?service_type=6"
        >
          {vi ? 'Tìm mentor trên Unstop' : 'Find a mentor on Unstop'}{' '}
          <ExternalLink size={16} />
        </a>
      </aside>
    </div>
  );
}
