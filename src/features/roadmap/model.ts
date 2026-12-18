import { fold } from '../../lib/format';
import type { Lang } from '../../lib/store';
import bank from './questions.json';

export const levels = ['Intern', 'Fresher', 'Junior', 'Senior'] as const;
export const skills = {
  python: {
    label: { vi: 'Python & xử lý dữ liệu', en: 'Python & data wrangling' },
    pattern: /\b(python|pandas|numpy|data cleaning|lam sach du lieu)\b/,
    course: 'Pandas',
    url: 'https://www.kaggle.com/learn/pandas',
    task: {
      vi: 'Làm sạch một CSV rồi ghi lại cách xử lý giá trị thiếu và khóa trùng.',
      en: 'Clean a CSV and document how you handled missing values and duplicates.',
    },
  },
  sql: {
    label: { vi: 'SQL & truy vấn', en: 'SQL & querying' },
    pattern: /\b(sql|mysql|postgresql|sqlite|bigquery|truy van)\b/,
    course: 'Intro to SQL',
    url: 'https://www.kaggle.com/learn/intro-to-sql',
    task: {
      vi: 'Viết một truy vấn JOIN và một báo cáo GROUP BY. Kiểm tra số dòng trước và sau JOIN.',
      en: 'Write a JOIN query and a GROUP BY report. Check row counts before and after the join.',
    },
  },
  stats: {
    label: {
      vi: 'Thống kê & đọc dữ liệu',
      en: 'Statistics & data interpretation',
    },
    pattern:
      /\b(statistics|statistical|thong ke|a\/b test|eda|truc quan hoa)\b/,
    course: 'Statistics and probability',
    url: 'https://www.khanacademy.org/math/statistics-probability',
    task: {
      vi: 'Vẽ histogram cho một cột số và giải thích khi nào nên dùng trung vị.',
      en: 'Plot a histogram for one numeric column and explain when the median is preferable.',
    },
  },
  ml: {
    label: {
      vi: 'Machine Learning & đánh giá',
      en: 'Machine learning & evaluation',
    },
    pattern:
      /\b(machine learning|hoc may|scikit.learn|sklearn|tensorflow|pytorch|xgboost)\b/,
    course: 'Intro to Machine Learning',
    url: 'https://www.kaggle.com/learn/intro-to-machine-learning',
    task: {
      vi: 'Tạo mô hình baseline, chia tập đúng cách và giải thích chỉ số đánh giá đã chọn.',
      en: 'Build a baseline, split the data correctly, and explain the evaluation metric you chose.',
    },
  },
};

export type Skill = keyof typeof skills;
export type Level = (typeof levels)[number];
export type Profile = {
  name: string;
  age: string;
  occupation: string;
  level: Level;
  work: number[];
  cv: string;
};

export const initialProfile: Profile = {
  name: '',
  age: '',
  occupation: '',
  level: 'Intern',
  work: [],
  cv: '',
};

export type WorkStyle = 'guided' | 'explore' | 'collaborate';
export type RoleGroup = 'student' | 'data' | 'engineering' | 'other';

export function roleGroup(occupation: string): RoleGroup {
  const input = fold(occupation);
  if (/\b(sinh vien|hoc sinh|student)\b/.test(input)) return 'student';
  if (/\b(data|phan tich|du lieu|analyst)\b/.test(input)) return 'data';
  if (/\b(ky su|developer|engineer|lap trinh|software)\b/.test(input))
    return 'engineering';
  return 'other';
}
export type Question = Omit<(typeof bank)[number], 'skill'> & { skill: Skill };
export const skillIds = Object.keys(skills) as Skill[];
export const questions = bank as Question[];
export const workStyles = {
  guided: { vi: 'Học theo từng bước', en: 'Guided learner' },
  explore: { vi: 'Thử nghiệm độc lập', en: 'Independent explorer' },
  collaborate: { vi: 'Học qua phối hợp', en: 'Collaborative learner' },
};
export const workQuestions = [
  {
    prompt: {
      vi: 'Khi gặp một tập dữ liệu mới, bạn thường bắt đầu thế nào?',
      en: 'How do you start with an unfamiliar dataset?',
    },
    choices: {
      vi: [
        'Tìm checklist hoặc notebook hướng dẫn',
        'Tự khám phá và ghi lại giả thuyết',
        'Trao đổi với người hiểu bài toán',
      ],
      en: [
        'Find a checklist or a walkthrough notebook',
        'Explore and record my own hypotheses',
        'Talk it through with someone who knows the problem',
      ],
    },
  },
  {
    prompt: {
      vi: 'Khi kết quả không như mong đợi, cách nào giúp bạn học tốt hơn?',
      en: 'What helps you learn when results surprise you?',
    },
    choices: {
      vi: [
        'So từng bước với ví dụ chuẩn',
        'Thử thay một yếu tố và đo lại',
        'Nhờ đồng đội cùng rà soát',
      ],
      en: [
        'Compare each step against a worked example',
        'Change one factor and measure again',
        'Ask a teammate to review it with me',
      ],
    },
  },
  {
    prompt: {
      vi: 'Bạn muốn luyện kỹ năng qua hình thức nào?',
      en: 'How would you prefer to practice?',
    },
    choices: {
      vi: [
        'Bài ngắn có hướng dẫn rõ',
        'Một thử thách mở với dữ liệu thật',
        'Một dự án nhóm có phản hồi',
      ],
      en: [
        'Short exercises with clear instructions',
        'An open challenge using real data',
        'A team project with feedback',
      ],
    },
  },
];

const styles = Object.keys(workStyles) as WorkStyle[];

export function workStyle(answers: number[]): WorkStyle {
  const counts = styles.map(
    (_, index) => answers.filter((answer) => answer === index).length,
  );
  const favorite = answers[answers.length - 1];
  const max = Math.max(...counts);
  return styles[counts[favorite] === max ? favorite : counts.indexOf(max)];
}

export function detectSkills(text: string) {
  const normalized = fold(text);
  return skillIds.filter((skill) => skills[skill].pattern.test(normalized));
}

export function defaultQuestions(
  signals: Skill[],
  style: WorkStyle,
  role: RoleGroup,
): Question[] {
  return skillIds.flatMap((skill) => {
    const group = questions.filter((question) => question.skill === skill);
    const start =
      signals.includes(skill) ||
      role === 'data' ||
      (role === 'engineering' && skill === 'python')
        ? 1
        : style === 'explore'
          ? 2
          : 0;
    return [group[start], group[(start + 1) % group.length]];
  });
}

export function validQuestionSet(ids: unknown): Question[] | null {
  if (!Array.isArray(ids) || ids.length !== 8 || new Set(ids).size !== 8)
    return null;
  const resolved = ids.map((id) =>
    questions.find((question) => question.id === id),
  );
  if (!resolved.every((question) => question !== undefined)) return null;
  return skillIds.every(
    (skill) =>
      resolved.filter((question) => question.skill === skill).length === 2,
  )
    ? resolved
    : null;
}

export function scoreAssessment(
  items: Question[],
  answers: Record<string, number>,
  evidence: Skill[],
) {
  return skillIds
    .map((skill) => {
      const covered = items.filter((question) => question.skill === skill);
      const correct = covered.filter(
        (question) => answers[question.id] === question.correct,
      ).length;
      return {
        skill,
        score: Math.round((correct / covered.length) * 100),
        correct,
        total: covered.length,
        evidence: evidence.includes(skill),
      };
    })
    .sort(
      (a, b) => a.score - b.score || Number(a.evidence) - Number(b.evidence),
    );
}

export type Scores = ReturnType<typeof scoreAssessment>;

export function defaultCase(style: WorkStyle, lang: Lang) {
  const cases = {
    guided: {
      vi: 'Có một CSV đơn hàng bị thiếu dữ liệu. Hãy mô tả hai bước bạn sẽ kiểm tra trước khi phân tích.',
      en: 'An orders CSV has missing values. Describe two checks you would run before analyzing it.',
    },
    explore: {
      vi: 'Tỷ lệ hủy đơn tăng đột ngột. Bạn sẽ kiểm tra giả thuyết đầu tiên bằng dữ liệu nào?',
      en: 'Order cancellations suddenly increased. What data would you use to check your first hypothesis?',
    },
    collaborate: {
      vi: 'Một đồng đội đề xuất mô hình dự đoán khách rời bỏ. Bạn sẽ hỏi gì để cả đội thống nhất cách đánh giá?',
      en: 'A teammate proposes a churn model. What would you ask to align the team on how to evaluate it?',
    },
  };
  return cases[style][lang];
}

export async function requestPlan(
  input: Record<string, unknown>,
  signal: AbortSignal,
): Promise<Record<string, unknown> | null> {
  if (import.meta.env.VITE_ROUTER === 'memory') return null;
  try {
    const response = await fetch('/api/personal-roadmap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify(input),
    });
    if (response.ok) {
      const plan = await response.json();
      if (plan?.source === 'ai') return plan;
    }
  } catch {
    // The local assessment remains available when the model cannot be reached.
  }
  return null;
}
