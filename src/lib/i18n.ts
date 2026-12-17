import { createContext, useContext } from 'react';

export type Lang = 'vi' | 'en';
export const LanguageContext = createContext<{
  lang: Lang;
  toggle: () => void;
}>({ lang: 'vi', toggle: () => {} });

const dict = {
  home: { vi: 'Trang chủ', en: 'Home' },
  projects: { vi: 'Dự án', en: 'Projects' },
  activities: { vi: 'Hoạt động', en: 'Your Activities' },
  createProject: { vi: 'Tạo dự án', en: 'Create Project' },
  login: { vi: 'Đăng nhập', en: 'Login' },
  searchPh: {
    vi: 'Tìm theo tên cuộc thi hoặc từ khoá',
    en: 'Search by competition name or keyword',
  },
  search: { vi: 'Tìm kiếm', en: 'Search' },
  categories: { vi: 'Danh mục', en: 'Subjects' },
  filters: { vi: 'Bộ lọc', en: 'Filters' },
  status: { vi: 'Trạng thái', en: 'Status' },
  type: { vi: 'Loại cuộc thi', en: 'Competition Type' },
  hostType: { vi: 'Loại đơn vị tổ chức', en: 'Host Type' },
  openTo: { vi: 'Đối tượng tham gia', en: 'Open To' },
  clear: { vi: 'Xoá lọc', en: 'Clear' },
  cantFind: {
    vi: 'Không thấy cuộc thi bạn quan tâm?',
    en: "Can't find your competition?",
  },
  cantFindSub: {
    vi: 'Đề xuất tên cuộc thi hoặc đường dẫn.',
    en: 'Suggest a competition by name or link.',
  },
  pasteLink: {
    vi: 'Dán link hoặc tên cuộc thi',
    en: 'Paste a link or competition name',
  },
  submit: { vi: 'Gửi', en: 'Submit' },
  signupBar: {
    vi: 'Đăng ký để nhận cuộc thi mới nhất và cập nhật từ hustly.space.',
    en: 'Sign up to get the latest competitions and hustly.space updates.',
  },
  signUp: { vi: 'Đăng ký', en: 'Sign Up' },
  trending: { vi: 'Đang thịnh hành', en: 'Trending Now' },
  deadlines: { vi: 'Hạn nộp sắp tới', en: 'Upcoming Deadlines' },
  seeMore: { vi: 'Xem thêm →', en: 'See more →' },
  closes: { vi: 'Đóng vào', en: 'Closes' },
  views: { vi: 'lượt xem', en: 'views' },
  inMatching: { vi: 'đang ghép đội', en: 'in team matching' },
  showing: { vi: 'Hiển thị', en: 'Showing' },
  of: { vi: 'trong số', en: 'of' },
  competitions: { vi: 'cuộc thi', en: 'competitions' },
  noResults: {
    vi: 'Không có cuộc thi nào khớp.',
    en: 'No competitions match.',
  },
  about: { vi: 'Giới thiệu cuộc thi', en: 'About the competition' },
  rounds: { vi: 'Vòng thi & lịch trình', en: 'Rounds & timeline' },
  prizes: { vi: 'Giải thưởng', en: 'Prizes' },
  applicants: { vi: 'Người đăng ký', en: 'Applicants' },
  applyOnHustly: { vi: 'Xem nguồn cuộc thi', en: 'View source' },
  footerLine: {
    vi: 'Khám phá các cuộc thi, kết nối và cùng phát triển dự án.',
    en: 'Discover competitions, connect and build projects together.',
  },
  contactUs: { vi: 'Liên hệ', en: 'Contact us' },
} as const;

export type Key = keyof typeof dict;

export function useT() {
  const { lang, toggle } = useContext(LanguageContext);
  return { t: (k: Key) => dict[k][lang], lang, toggle };
}
