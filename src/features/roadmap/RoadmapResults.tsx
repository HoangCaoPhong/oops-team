import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { byId } from '../../data';
import type { Lang } from '../../lib/store';
import { registrationOpen } from '../../../server/mockOverview.mjs';
import {
  type Question,
  type Scores,
  type Skill,
  type WorkStyle,
  skills,
  workStyles,
} from './model';
import type { Profile } from './model';

export type Advice = { skill: Skill; action: string; lang: Lang };

export default function RoadmapResults({
  profile,
  hasCv,
  style,
  score,
  items,
  answers,
  reflection,
  advice,
  pending,
  back,
  restart,
  lang,
}: {
  profile: Profile;
  hasCv: boolean;
  style: WorkStyle;
  score: Scores;
  items: Question[];
  answers: Record<string, number>;
  reflection: string;
  advice: Advice | null;
  pending: boolean;
  back: () => void;
  restart: () => void;
  lang: Lang;
}) {
  const vi = lang === 'vi';
  const lead = advice
    ? score.find(({ skill }) => skill === advice.skill)!
    : score[0];
  const priorities = [
    lead,
    ...score.filter(({ skill }) => skill !== lead.skill),
  ].slice(0, 2);
  const correct = score.reduce((sum, item) => sum + item.correct, 0);
  const hackathon = byId.get('hack-at-hustly');
  const open = hackathon && registrationOpen(hackathon);

  return (
    <div className="roadmap-result">
      <div className="roadmap-panel roadmap-summary">
        <div>
          <h3>
            {vi
              ? `Lộ trình của ${profile.name.trim()}`
              : `${profile.name.trim()}’s roadmap`}
          </h3>
          <p className="roadmap-muted">
            {vi ? 'Phong cách học' : 'Learning style'} ·{' '}
            {workStyles[style][lang]} · {profile.level}
          </p>
        </div>
        <strong>
          {correct}/{items.length} <small>{vi ? 'câu đúng' : 'correct'}</small>
        </strong>
      </div>

      <section className="roadmap-panel" aria-labelledby="roadmap-skills">
        <h3 id="roadmap-skills">
          {vi ? 'Chỉ số kỹ năng' : 'Skill assessment'}
        </h3>
        <p className="roadmap-muted">
          {vi
            ? 'Mỗi nhóm có hai câu trắc nghiệm ở mức Intern. Kỹ năng xuất hiện trong CV giúp sắp ưu tiên khi đồng điểm; điểm chỉ dựa trên câu trả lời.'
            : 'Each skill has two Intern-level questions. CV mentions break ties when prioritizing skills. Scores come from quiz answers.'}
        </p>
        <div className="roadmap-scores">
          {score.map((result) => (
            <div className="roadmap-score" key={result.skill}>
              <div>
                <strong>{skills[result.skill].label[lang]}</strong>
                <span>
                  {result.score}% · {result.correct}/{result.total}
                </span>
              </div>
              <progress
                max={100}
                value={result.score}
                aria-label={skills[result.skill].label[lang]}
              />
              <small>
                {hasCv
                  ? result.evidence
                    ? vi
                      ? 'Có kỹ năng được nhắc trong CV'
                      : 'Skill mentioned in CV'
                    : vi
                      ? 'Chưa nhận diện kỹ năng trong CV'
                      : 'No skill mention detected in CV'
                  : vi
                    ? 'Chưa bổ sung CV'
                    : 'CV not provided'}
              </small>
            </div>
          ))}
        </div>
      </section>

      <section className="roadmap-panel" aria-labelledby="roadmap-plan">
        <h3 id="roadmap-plan">
          {vi ? 'Lộ trình đề xuất' : 'Recommended roadmap'}
        </h3>
        <p className="roadmap-muted">
          {vi
            ? `Bắt đầu với ${skills[lead.skill].label.vi}. Mục tiêu của bạn là ${profile.level}; đề mẫu dùng chuẩn Intern.`
            : `Start with ${skills[lead.skill].label.en}. Your goal is ${profile.level}; the sample quiz uses the Intern baseline.`}
        </p>
        {pending && (
          <p role="status" className="roadmap-muted">
            {vi ? 'Đang chuẩn bị gợi ý…' : 'Preparing suggestions…'}
          </p>
        )}
        {advice?.lang === lang && (
          <p className="roadmap-advice">
            <strong>
              {vi ? 'Việc tiếp theo do AI đề xuất' : 'AI-suggested next action'}
            </strong>
            <br />
            {advice.action}
          </p>
        )}
        <div className="roadmap-recommendations">
          {priorities.map(({ skill }) => (
            <a
              className="roadmap-resource"
              href={skills[skill].url}
              target="_blank"
              rel="noreferrer"
              key={skill}
            >
              <BookOpen size={18} aria-hidden="true" />
              <span>
                <strong>{skills[skill].course}</strong>
                <small>{skills[skill].task[lang]}</small>
              </span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          ))}
          {(style !== 'collaborate' || !hackathon) && (
            <a
              className="roadmap-resource"
              href="https://www.kaggle.com/competitions/titanic"
              target="_blank"
              rel="noreferrer"
            >
              <Trophy size={18} aria-hidden="true" />
              <span>
                <strong>Kaggle · Titanic</strong>
                <small>
                  {vi
                    ? 'Luyện làm sạch dữ liệu, tạo baseline và đánh giá dự đoán.'
                    : 'Practice data cleaning, building a baseline, and evaluating predictions.'}
                </small>
              </span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          )}
          {hackathon && (
            <Link
              className="roadmap-resource"
              to={'/c/' + hackathon.id}
              target={
                import.meta.env.VITE_ROUTER === 'memory' ? undefined : '_blank'
              }
              rel="noreferrer"
            >
              <Trophy size={18} aria-hidden="true" />
              <span>
                <strong>{hackathon.title}</strong>
                <small>
                  {open
                    ? vi
                      ? 'Đang nhận đăng ký. Thử đưa mô hình vào demo cùng đội.'
                      : 'Registration is open. Turn a model into a team demo.'
                    : vi
                      ? 'Tham khảo đề và cấu trúc cuộc thi để tập demo theo nhóm.'
                      : 'Use the archived format to rehearse a team demo.'}
                </small>
              </span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
      </section>

      <details className="roadmap-panel roadmap-review">
        <summary>
          {vi ? 'Xem đáp án và giải thích' : 'Review answers and explanations'}
        </summary>
        <ol>
          {items.map((question, index) => (
            <li key={question.id}>
              <strong>
                {index + 1}. {question.prompt[lang]}
              </strong>
              <p>
                {vi ? 'Bạn chọn' : 'Your answer'} ·{' '}
                {question.choices[lang][answers[question.id]]}
              </p>
              <p>
                {vi ? 'Đáp án' : 'Answer'} ·{' '}
                {question.choices[lang][question.correct]}
              </p>
              <p className="roadmap-muted">{question.explanation[lang]}</p>
            </li>
          ))}
        </ol>
        {reflection.trim() && (
          <p className="roadmap-note">
            {vi ? 'Ghi chú thực hành' : 'Practice note'} · {reflection.trim()}
          </p>
        )}
      </details>
      <div className="roadmap-actions">
        <button type="button" className="roadmap-primary" onClick={back}>
          <ArrowLeft size={16} aria-hidden="true" />{' '}
          {vi ? 'Về bài test' : 'Back to assessment'}
        </button>
        <button type="button" className="roadmap-secondary" onClick={restart}>
          <RotateCcw size={16} aria-hidden="true" />{' '}
          {vi ? 'Làm bài mới' : 'Start a new assessment'}
        </button>
      </div>
    </div>
  );
}
