import { actions, useStore, type Lang } from './store';

const dict = {
  home: { vi: 'Trang chủ', en: 'Home' },
  projects: { vi: 'Dự án', en: 'Projects' },
  people: { vi: 'Bảng xếp hạng', en: 'Leaderboard' },
  study: { vi: 'Học tập', en: 'Study' },
  activities: { vi: 'Hoạt động', en: 'Your Activities' },
  enterprise: { vi: 'Doanh nghiệp', en: 'Business' },
  aboutPage: { vi: 'Giới thiệu', en: 'About' },
  upgrade: { vi: 'Nâng cấp', en: 'Upgrade' },
  createProject: { vi: 'Tạo dự án', en: 'Create Project' },
  login: { vi: 'Đăng nhập', en: 'Login' },
  myProfile: { vi: 'Hồ sơ của tôi', en: 'My profile' },
  searchPh: {
    vi: 'Tìm cuộc thi, lĩnh vực hoặc đối tượng',
    en: 'Search by competition, topic or eligibility',
  },
  search: { vi: 'Tìm kiếm', en: 'Search' },
  categories: { vi: 'Lĩnh vực', en: 'Subjects' },
  filters: { vi: 'Bộ lọc', en: 'Filters' },
  status: { vi: 'Trạng thái', en: 'Status' },
  type: { vi: 'Loại cuộc thi', en: 'Competition Type' },
  hostType: { vi: 'Đơn vị tổ chức', en: 'Host Type' },
  openTo: { vi: 'Dành cho', en: 'Open To' },
  clear: { vi: 'Xoá lọc', en: 'Clear' },
  cantFind: {
    vi: 'Không thấy cuộc thi của bạn?',
    en: "Can't find your competition?",
  },
  cantFindSub: {
    vi: 'Gửi link cho chúng mình, sẽ thêm trong 24h.',
    en: "Send us the link — we'll add it within 24h.",
  },
  pasteLink: {
    vi: 'Dán link hoặc tên cuộc thi',
    en: 'Paste a link or competition name',
  },
  submit: { vi: 'Gửi', en: 'Submit' },
  signupBar: {
    vi: 'Đăng ký để nhận cuộc thi mới nhất và tin từ hustly.space.',
    en: 'Sign up to get the latest competitions and hustly.space updates.',
  },
  signUp: { vi: 'Đăng ký', en: 'Sign Up' },
  trending: { vi: 'Đang thịnh hành', en: 'Trending Now' },
  deadlines: { vi: 'Sắp hết hạn', en: 'Upcoming Deadlines' },
  seeMore: { vi: 'Xem thêm →', en: 'See more →' },
  closes: { vi: 'Đóng', en: 'Closes' },
  views: { vi: 'lượt xem', en: 'views' },
  inMatching: { vi: 'đang ghép đội', en: 'in team matching' },
  team: { vi: 'Đội', en: 'Team' },
  showing: { vi: 'Hiển thị', en: 'Showing' },
  of: { vi: 'trên', en: 'of' },
  competitions: { vi: 'cuộc thi', en: 'competitions' },
  noResults: {
    vi: 'Không có cuộc thi nào khớp.',
    en: 'No competitions match.',
  },
  aiOverview: { vi: 'Tổng quan AI', en: 'AI overview' },
  aiThinking: { vi: 'Đang tổng hợp kết quả…', en: 'Summarising the results…' },
  aiDisclaimer: {
    vi: 'AI có thể sai. Kiểm tra lại hạn và thể lệ trên trang cuộc thi.',
    en: 'AI can be wrong. Check deadlines and rules on the competition page.',
  },
  aiMock: { vi: 'Tóm tắt theo dữ liệu', en: 'Data summary' },
  tips: { vi: 'Mẹo', en: 'Tips' },
  picks: { vi: 'Gợi ý phù hợp', en: 'Best matches' },
  back: { vi: '← Danh sách cuộc thi', en: '← All competitions' },
  about: { vi: 'Giới thiệu cuộc thi', en: 'About the competition' },
  rounds: { vi: 'Vòng thi & lịch trình', en: 'Rounds & timeline' },
  prizes: { vi: 'Giải thưởng', en: 'Prizes' },
  organizers: { vi: 'Ban tổ chức', en: 'Organizers' },
  location: { vi: 'Địa điểm', en: 'Location' },
  teamSize: { vi: 'Số người/đội', en: 'Team size' },
  applicants: { vi: 'Người đăng ký', en: 'Applicants' },
  applyOnHustly: { vi: 'Xem trên hustly.space', en: 'View on hustly.space' },
  follow: { vi: 'Theo dõi', en: 'Follow' },
  following: { vi: 'Đang theo dõi', en: 'Following' },
  addFriend: { vi: 'Kết bạn', en: 'Add friend' },
  requested: { vi: 'Đã gửi lời mời', en: 'Request sent' },
  friends: { vi: 'Bạn bè', en: 'Friends' },
  accept: { vi: 'Chấp nhận', en: 'Accept' },
  posts: { vi: 'Bài đăng', en: 'Posts' },
  achievements: { vi: 'Thành tích', en: 'Achievements' },
  contact: { vi: 'Liên hệ cho nhà tuyển dụng', en: 'Contact for recruiters' },
  footerLine: {
    vi: 'Khám phá cuộc thi, tìm đồng đội và ghi lại thành tích của bạn.',
    en: 'Discover competitions, meet teammates and track your achievements.',
  },
  contactUs: { vi: 'Liên hệ', en: 'Contact us' },
} as const;

export type Key = keyof typeof dict;

export function useT() {
  const lang = useStore((s) => s.lang);
  return {
    t: (k: Key) => dict[k][lang],
    lang: lang as Lang,
    toggle: () => actions.setLang(lang === 'vi' ? 'en' : 'vi'),
  };
}
