/**
 * DEMO PROFILES — fictional people for the hackathon demo. None of these are real users,
 * and their achievements are made up to show how the ranking works.
 */
import type { Achievement } from '../lib/hcore';

export interface Person {
  handle: string;
  name: string;
  avatar: string; // initials-based, generated in the UI when empty
  school: string;
  headline: string;
  location: string;
  skills: string[];
  lookingFor: string;
  contact: {
    email: string;
    linkedin?: string;
    github?: string;
    openToRecruiters: boolean;
  };
  followers: number;
  achievements: Achievement[];
  demo: true;
}

const a = (
  competitionId: string | null,
  title: string,
  tier: Achievement['tier'],
  result: Achievement['result'],
  year: number,
  verified = true,
): Achievement => ({
  competitionId,
  title,
  tier,
  result,
  year,
  verified,
});

export const people: Person[] = [
  {
    handle: 'linh.data',
    name: 'Trần Khánh Linh',
    avatar: '',
    school: 'Demo University of Economics',
    headline: 'Data analyst · case competitions',
    location: 'Hà Nội',
    skills: ['SQL', 'Power BI', 'Case solving'],
    lookingFor: 'Đồng đội làm case quốc tế',
    contact: {
      email: 'linh.demo@example.com',
      linkedin: 'linkedin.com/in/demo-linh',
      openToRecruiters: true,
    },
    followers: 312,
    demo: true,
    achievements: [
      a(
        'mit-50k-vietnam',
        'MIT $50K Vietnam Entrepreneurship Competition',
        'A',
        'Finalist',
        2025,
      ),
      a(null, 'Demo National Case Challenge', 'B', 'Winner', 2026),
      a(null, 'Demo Faculty Business Case', 'C', 'Winner', 2025),
    ],
  },
  {
    handle: 'quang.dev',
    name: 'Phạm Minh Quang',
    avatar: '',
    school: 'Demo University of Technology',
    headline: 'Full-stack dev · hackathons',
    location: 'Hà Nội',
    skills: ['React', 'Node.js', 'Postgres'],
    lookingFor: 'Designer cho hackathon tháng 1',
    contact: {
      email: 'quang.demo@example.com',
      github: 'github.com/demo-quang',
      openToRecruiters: true,
    },
    followers: 540,
    demo: true,
    achievements: [
      a(
        'acsl-2026-2027',
        'American Computer Science League (ACSL)',
        'A',
        'Honorable Mention',
        2025,
      ),
      a(null, 'Demo Hanoi Hackathon', 'B', '1st Runner-up', 2026),
      a(null, 'Demo Code Sprint', 'C', 'Winner', 2026),
      a(null, 'Demo AI Challenge', 'B', 'Participant', 2026, false),
    ],
  },
  {
    handle: 'my.design',
    name: 'Lê Hà My',
    avatar: '',
    school: 'Demo University of Fine Arts',
    headline: 'UI/UX & poster design',
    location: 'Hồ Chí Minh',
    skills: ['Figma', 'Illustration', 'Branding'],
    lookingFor: 'Team startup cần designer',
    contact: { email: 'my.demo@example.com', openToRecruiters: true },
    followers: 880,
    demo: true,
    achievements: [
      a(
        'if-design-student-award-2027',
        'iF DESIGN STUDENT AWARD',
        'A',
        'Honorable Mention',
        2026,
      ),
      a(
        'factorz-tai-xinh-bo-mach',
        'Cuộc thi sáng tạo “Tái xinh bo mạch” - FactorZ',
        'C',
        'Winner',
        2026,
      ),
      a(
        'animayo-2027-poster',
        'Animayo Gran Canaria Poster Competition',
        'A',
        'Finalist',
        2025,
      ),
    ],
  },
  {
    handle: 'duc.green',
    name: 'Nguyễn Văn Đức',
    avatar: '',
    school: 'Demo High School for the Gifted',
    headline: 'Climate tech · high school founder',
    location: 'Đà Nẵng',
    skills: ['Pitching', 'Research', 'Arduino'],
    lookingFor: 'Mentor về ESG',
    contact: { email: 'duc.demo@example.com', openToRecruiters: false },
    followers: 120,
    demo: true,
    achievements: [
      a('earth-prize-2027', 'The Earth Prize', 'A', 'Participant', 2026),
      a(
        'diamond-challenge-2026-2027',
        'The Diamond Challenge',
        'A',
        'Finalist',
        2026,
      ),
    ],
  },
  {
    handle: 'thu.research',
    name: 'Đỗ Minh Thư',
    avatar: '',
    school: 'Demo University of Social Sciences',
    headline: 'International relations · academic writing',
    location: 'Hà Nội',
    skills: ['Academic writing', 'Policy analysis'],
    lookingFor: 'Nhóm nghiên cứu chính sách',
    contact: { email: 'thu.demo@example.com', openToRecruiters: true },
    followers: 205,
    demo: true,
    achievements: [
      a(
        'hir-writing-2026',
        'HIR Academic Writing Contest',
        'A',
        '2nd Runner-up',
        2025,
      ),
      a(null, 'Demo Youth Policy Forum', 'B', 'Finalist', 2026),
    ],
  },
  {
    handle: 'khoa.pitch',
    name: 'Bùi Đăng Khoa',
    avatar: '',
    school: 'Demo Foreign Trade University',
    headline: 'Business development · pitching',
    location: 'Hà Nội',
    skills: ['Pitch deck', 'Financial model', 'Sales'],
    lookingFor: 'CTO cho ý tưởng edtech',
    contact: {
      email: 'khoa.demo@example.com',
      linkedin: 'linkedin.com/in/demo-khoa',
      openToRecruiters: true,
    },
    followers: 410,
    demo: true,
    achievements: [
      a(
        'blue-ocean-2027',
        'Blue Ocean Student Entrepreneur Competition',
        'A',
        'Winner',
        2025,
      ),
      a('hack-at-hustly', 'HACK@HUSTLY', 'B', 'Participant', 2026, false),
    ],
  },
  {
    handle: 'an.newbie',
    name: 'Vũ Thanh An',
    avatar: '',
    school: 'Demo University of Engineering',
    headline: 'Năm nhất · đang tìm cuộc thi đầu tiên',
    location: 'Hà Nội',
    skills: ['Python', 'Excel'],
    lookingFor: 'Đội hackathon cho người mới',
    contact: { email: 'an.demo@example.com', openToRecruiters: false },
    followers: 18,
    demo: true,
    achievements: [
      a(null, 'Demo Faculty Coding Contest', 'C', 'Participant', 2026),
    ],
  },
];

export const peopleByHandle = new Map(people.map((p) => [p.handle, p]));

export interface Post {
  id: string;
  author: string; // handle, or 'me'
  text: string;
  createdAt: string;
  likes: number;
  competitionId?: string;
}

export const seedPosts: Post[] = [
  {
    id: 'p1',
    author: 'quang.dev',
    text: 'Team mình còn thiếu 1 bạn designer cho hackathon tháng 1, ai quan tâm nhắn mình nhé!',
    createdAt: '2026-12-16T09:12:00+07:00',
    likes: 14,
  },
  {
    id: 'p2',
    author: 'my.design',
    text: 'Vừa nộp bài iF Design Student Award. Kinh nghiệm: chuẩn bị portfolio sớm vì phần mô tả dự án tốn thời gian hơn mình nghĩ.',
    createdAt: '2026-12-15T20:40:00+07:00',
    likes: 37,
    competitionId: 'if-design-student-award-2027',
  },
  {
    id: 'p3',
    author: 'linh.data',
    text: 'Chia sẻ template phân tích case 5 bước mình hay dùng, comment để nhận nha.',
    createdAt: '2026-12-14T08:05:00+07:00',
    likes: 52,
  },
  {
    id: 'p4',
    author: 'khoa.pitch',
    text: 'MIT $50K Vietnam còn khoảng 2 tuần nhận đơn. Ai cần góp ý pitch deck thì mình review miễn phí cuối tuần này.',
    createdAt: '2026-12-16T22:30:00+07:00',
    likes: 21,
    competitionId: 'mit-50k-vietnam',
  },
];
