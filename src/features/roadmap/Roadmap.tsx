import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChartNoAxesColumnIncreasing,
  Check,
  ClipboardList,
  Compass,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useT } from '../../lib/i18n';
import {
  defaultCase,
  defaultQuestions,
  detectSkills,
  initialProfile,
  roleGroup,
  requestPlan,
  scoreAssessment,
  type Question,
  type Skill,
  skills,
  validQuestionSet,
  workStyle,
  workStyles,
} from './model';
import RoadmapProfile from './RoadmapProfile';
import RoadmapResults, { type Advice } from './RoadmapResults';
import './roadmap.css';

const stepIcons = [UserRound, ClipboardList, ChartNoAxesColumnIncreasing];
const stepNames = {
  vi: ['Hồ sơ', 'Bài test', 'Lộ trình'],
  en: ['Profile', 'Assessment', 'Roadmap'],
};

export default function Roadmap() {
  const { lang } = useT();
  const vi = lang === 'vi';
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState(initialProfile);
  const [items, setItems] = useState<Question[]>([]);
  const [assessmentKey, setAssessmentKey] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [aiCase, setAiCase] = useState<{
    text: string;
    lang: typeof lang;
  } | null>(null);
  const [reflection, setReflection] = useState('');
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(0);
  const style = workStyle(profile.work);
  const evidence = detectSkills(profile.cv);
  const role = roleGroup(profile.occupation);
  const currentAssessmentKey = JSON.stringify([
    profile.level,
    style,
    role,
    evidence,
  ]);
  const canResume = assessmentKey === currentAssessmentKey;
  const commonInput = {
    lang,
    level: profile.level,
    style,
    role,
    signals: evidence,
  };

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    stepHeading.current?.focus();
  }, [step]);

  function cancelRequest() {
    request.current?.abort();
    request.current = null;
    setPending(false);
  }

  function goBack(target: number) {
    cancelRequest();
    setStep(target);
  }

  async function getPlan(input: Record<string, unknown>) {
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setPending(true);
    const plan = await requestPlan(
      input,
      AbortSignal.any([controller.signal, AbortSignal.timeout(22_000)]),
    );
    if (controller.signal.aborted) return undefined;
    setPending(false);
    return plan;
  }

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (
      !profile.name.trim() ||
      !profile.occupation.trim() ||
      profile.work.filter(Number.isInteger).length !== 3
    )
      return;
    if (canResume) {
      setStep(1);
      return;
    }
    const plan = await getPlan({ ...commonInput, phase: 'assessment' });
    if (plan === undefined) return;
    const aiItems = validQuestionSet(plan?.ids);
    setItems(aiItems ?? defaultQuestions(evidence, style, role));
    setAssessmentKey(currentAssessmentKey);
    setAiCase(
      aiItems &&
        typeof plan?.reflection === 'string' &&
        plan.reflection.length > 0 &&
        plan.reflection.length <= 350
        ? { text: plan.reflection, lang }
        : null,
    );
    setAnswers({});
    setReflection('');
    setAdvice(null);
    setStep(1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (items.some((item) => answers[item.id] === undefined)) return;
    const score = scoreAssessment(items, answers, evidence);
    const { score: lowest, evidence: leastEvidence } = score[0];
    const priorities = score
      .filter((row) => row.score === lowest && row.evidence === leastEvidence)
      .map((row) => row.skill);
    setAdvice(null);
    setStep(2);
    const plan = await getPlan({
      ...commonInput,
      phase: 'recommendations',
      priorities,
    });
    if (
      typeof plan?.priority === 'string' &&
      priorities.includes(plan.priority as Skill) &&
      typeof plan.action === 'string' &&
      plan.action.length > 0 &&
      plan.action.length <= 350
    )
      setAdvice({ skill: plan.priority as Skill, action: plan.action, lang });
  }

  function restart() {
    cancelRequest();
    setProfile(initialProfile);
    setItems([]);
    setAssessmentKey(null);
    setAnswers({});
    setAiCase(null);
    setReflection('');
    setAdvice(null);
    setStep(0);
  }

  const stepTitle =
    step === 0
      ? vi
        ? 'Thông tin & phong cách học'
        : 'Profile and learning style'
      : step === 1
        ? vi
          ? 'Bài test chuyên ngành'
          : 'Technical assessment'
        : vi
          ? 'Kết quả và lộ trình'
          : 'Results and roadmap';

  return (
    <div className="roadmap">
      <Link to="/" className="roadmap-back">
        <ArrowLeft size={16} aria-hidden="true" />{' '}
        {vi ? 'Về trang cuộc thi' : 'Back to competitions'}
      </Link>
      <header className="roadmap-hero">
        <span className="roadmap-emblem">
          <Compass size={28} aria-hidden="true" />
        </span>
        <div>
          <h1>
            {vi
              ? 'Bài test lộ trình cá nhân hóa'
              : 'Personalized roadmap assessment'}
          </h1>
          <p>
            {vi
              ? 'Xác định kỹ năng cần luyện và chọn khóa học hoặc cuộc thi phù hợp.'
              : 'Find the skills to practice and get targeted courses and competitions.'}
          </p>
        </div>
      </header>

      <ol className="roadmap-steps" aria-label={vi ? 'Tiến trình' : 'Progress'}>
        {stepNames[lang].map((label, index) => {
          const Icon = index < step ? Check : stepIcons[index];
          return (
            <li key={label} aria-current={index === step ? 'step' : undefined}>
              {index < step ? (
                <button
                  type="button"
                  className="roadmap-step"
                  onClick={() => goBack(index)}
                >
                  <Icon size={16} aria-hidden="true" /> {label}
                </button>
              ) : (
                <span className="roadmap-step">
                  <Icon size={16} aria-hidden="true" /> {label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <h2 className="roadmap-step-heading" tabIndex={-1} ref={stepHeading}>
        {stepTitle}
      </h2>

      {step === 0 && (
        <RoadmapProfile
          profile={profile}
          update={(patch) =>
            setProfile((current) => ({ ...current, ...patch }))
          }
          start={start}
          busy={pending}
          canResume={canResume}
          lang={lang}
        />
      )}
      {step === 1 && (
        <form className="roadmap-form" onSubmit={submit}>
          <p className="roadmap-muted">
            {vi
              ? `${items.length} câu trắc nghiệm · ${workStyles[style].vi}`
              : `${items.length} multiple-choice questions · ${workStyles[style].en}`}
          </p>
          <p className="roadmap-note">
            {aiCase
              ? vi
                ? 'AI chọn câu hỏi từ ngân hàng Hustly.'
                : 'AI selected questions from Hustly’s question bank.'
              : vi
                ? 'Đề mẫu chọn từ ngân hàng Hustly theo hồ sơ của bạn.'
                : 'The demo selects questions from Hustly’s question bank using your profile.'}
          </p>
          {items.map((question, index) => (
            <fieldset
              className="roadmap-panel roadmap-question"
              key={question.id}
            >
              <legend>
                {index + 1}. {question.prompt[lang]}
              </legend>
              <p className="roadmap-muted">
                {skills[question.skill].label[lang]}
              </p>
              {question.choices[lang].map((choice, option) => (
                <label className="roadmap-option" key={choice}>
                  <input
                    type="radio"
                    required
                    name={question.id}
                    checked={answers[question.id] === option}
                    onChange={() =>
                      setAnswers((current) => ({
                        ...current,
                        [question.id]: option,
                      }))
                    }
                  />
                  <span>{choice}</span>
                </label>
              ))}
            </fieldset>
          ))}
          <div className="roadmap-panel">
            <label>
              {vi
                ? 'Tình huống thực hành (không bắt buộc)'
                : 'Practice scenario (optional)'}
              <span className="roadmap-muted">
                {aiCase?.lang === lang ? aiCase.text : defaultCase(style, lang)}
              </span>
              <textarea
                value={reflection}
                onChange={(event) => setReflection(event.target.value)}
                maxLength={700}
                rows={4}
              />
            </label>
            <p className="roadmap-muted">
              {vi
                ? 'Câu trả lời lưu trong phiên này để bạn tự đối chiếu.'
                : 'Your response stays in this session for your own review.'}
            </p>
          </div>
          <div className="roadmap-actions">
            <button
              type="button"
              className="roadmap-secondary"
              onClick={() => goBack(0)}
            >
              <ArrowLeft size={16} aria-hidden="true" />{' '}
              {vi ? 'Về hồ sơ' : 'Back to profile'}
            </button>
            <button type="submit" className="roadmap-primary">
              {vi ? 'Xem lộ trình' : 'See my roadmap'}{' '}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <RoadmapResults
          profile={profile}
          hasCv={!!profile.cv.trim()}
          items={items}
          answers={answers}
          score={scoreAssessment(items, answers, evidence)}
          style={style}
          reflection={reflection}
          advice={advice}
          pending={pending}
          back={() => goBack(1)}
          restart={restart}
          lang={lang}
        />
      )}
    </div>
  );
}
