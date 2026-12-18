/**
 * DEMO CONTEST INSIGHTS — fictional expert panels, reviews and products used to
 * exercise the detail page. Every item here is shown with a "Demo" label.
 */
import type {
  Assessment,
  ParticipantReview,
  Rating,
} from '../contest-ranking/scoring';
import type { Result } from '../../lib/orank';

export type ExpertReview = {
  name: string;
  role: string;
  stars: Rating;
  date: string;
  title: string;
  body: string;
};

export type ReviewNote = ParticipantReview & {
  name: string;
  date: string;
  title: string;
  body: string;
};

export type Product = {
  name: string;
  team: string;
  url: string;
  award?: string;
  summary: string;
};

export type Insight = {
  assessment: Assessment;
  experts: ExpertReview[];
  reviews: ReviewNote[];
  products: Product[];
  /** Demo profiles who entered this season but have no published result yet. */
  entrants: { handle: string; result?: Result; note: string }[];
};

const pass = [1, 1, 1, 1] as const;
const three = [1, 1, 1, 0] as const;
const two = [1, 1, 0, 0] as const;
const eligibility = [1, 1, 1, 1, 1, 1] as const;

export const insights: Record<string, Insight> = {
  'hack-at-hustly': {
    assessment: {
      eligibility,
      reviewed: true,
      groups: {
        OC: [pass, pass],
        AQ: [pass, three],
        JQ: [pass, three],
        SC: [three, pass],
        EI: [pass, three],
      },
    },
    experts: [
      {
        name: 'Nguyễn Hoài Nam',
        role: 'Kỹ sư phần mềm, giám khảo khách mời',
        stars: 5,
        date: '2026-12-14',
        title: 'Đề bài sát thực tế',
        body: 'Bài toán đến từ doanh nghiệp thật, có bộ dữ liệu và tiêu chí chấm công bố trước. Thời gian 72 giờ đủ để đội làm ra bản chạy được.',
      },
      {
        name: 'Lê Thu Hà',
        role: 'Product lead, cố vấn Demo Day',
        stars: 4,
        date: '2026-12-15',
        title: 'Phản hồi kỹ, cần thêm thời gian pitch',
        body: 'Mỗi đội nhận phiếu chấm có nhận xét. Vòng pitch 5 phút hơi ngắn với các sản phẩm có phần AI phức tạp.',
      },
      {
        name: 'Trịnh Quốc Bảo',
        role: 'Nhà đầu tư thiên thần',
        stars: 5,
        date: '2026-12-16',
        title: 'Có đường đi tiếp sau cuộc thi',
        body: 'Ba đội đứng đầu được giới thiệu vào chương trình ươm tạo. Đây là điểm cộng lớn về giá trị sau cuộc thi.',
      },
    ],
    reviews: [
      {
        participantId: 'demo-r1',
        name: 'minhanh.codes',
        stars: 5,
        verification: 'approved',
        evidence: 'certificate',
        date: '2026-12-15',
        title: 'Mentor hỗ trợ nhiệt tình',
        body: 'Đội mình bí ở phần triển khai, mentor ngồi gỡ cùng đến 1 giờ sáng. Lịch trình rõ ràng từ đầu.',
      },
      {
        participantId: 'demo-r2',
        name: 'tuanle',
        stars: 4,
        verification: 'approved',
        evidence: 'organizer-email',
        date: '2026-12-16',
        title: 'Tổ chức online mượt',
        body: 'Discord chia kênh hợp lý, thông báo đúng giờ. Mong năm sau có thêm một buổi gặp trực tiếp.',
      },
      {
        participantId: 'demo-r3',
        name: 'bao.ngoc',
        stars: 5,
        verification: 'approved',
        evidence: 'certificate',
        date: '2026-12-16',
        title: 'Đáng để thử ít nhất một lần',
        body: 'Lần đầu đi hackathon nhưng không bị ngợp. Phiếu chấm có nhận xét cụ thể nên biết mình cần cải thiện gì.',
      },
      {
        participantId: 'demo-r4',
        name: 'khang.dev',
        stars: 3,
        verification: 'approved',
        evidence: 'organizer-email',
        date: '2026-12-17',
        title: 'Đề hay nhưng thời gian gấp',
        body: 'Vòng 2 chỉ có 48 giờ để sửa theo góp ý, đội mình chưa kịp làm phần đo lường.',
      },
      {
        participantId: 'demo-r5',
        name: 'an.nguyen',
        stars: 1,
        verification: 'pending',
        date: '2026-12-17',
        title: 'Chưa xác minh',
        body: 'Đánh giá này chưa có minh chứng nên không được tính điểm.',
      },
    ],
    products: [
      {
        name: 'GreenRoute',
        team: 'Đội Lá Xanh',
        url: 'https://example.com/greenroute',
        award: 'Giải Nhất',
        summary: 'Gợi ý lộ trình giao hàng ít phát thải cho shipper nội thành.',
      },
      {
        name: 'StudyBuddy AI',
        team: 'Đội 3AM',
        url: 'https://example.com/studybuddy',
        award: 'Giải Nhì',
        summary: 'Trợ lý ôn thi tạo câu hỏi từ giáo trình của chính sinh viên.',
      },
      {
        name: 'Chợ Quê Online',
        team: 'Đội Mạ Non',
        url: 'https://example.com/choque',
        summary: 'Sàn bán nông sản theo mùa, kết nối thẳng nhà vườn.',
      },
    ],
    entrants: [
      {
        handle: 'quang.dev',
        note: 'Trưởng nhóm kỹ thuật, Đội Lá Xanh',
      },
      {
        handle: 'my.design',
        note: 'Thiết kế sản phẩm, Đội 3AM',
      },
      {
        handle: 'an.newbie',
        note: 'Lần đầu tham gia hackathon',
      },
    ],
  },
  'factorz-tai-xinh-bo-mach': {
    assessment: {
      eligibility,
      reviewed: true,
      groups: {
        OC: [three, three],
        AQ: [three, three],
        JQ: [three, two],
        SC: [two, three],
        EI: [three, three],
      },
    },
    experts: [
      {
        name: 'Đỗ Minh Châu',
        role: 'Giảng viên thiết kế công nghiệp',
        stars: 4,
        date: '2026-11-20',
        title: 'Ý tưởng tái chế có chiều sâu',
        body: 'Đề bài khuyến khích tái sử dụng linh kiện thật. Hội đồng nên công bố hồ sơ giám khảo sớm hơn.',
      },
    ],
    reviews: [
      {
        participantId: 'demo-f1',
        name: 'hoa.makes',
        stars: 4,
        verification: 'approved',
        evidence: 'certificate',
        date: '2026-11-22',
        title: 'Vui và sáng tạo',
        body: 'Được BTC gửi bo mạch cũ tận nơi để làm. Phần chấm điểm hơi chậm công bố.',
      },
    ],
    products: [
      {
        name: 'Đèn ngủ Bo Xanh',
        team: 'Nhóm Tái Sinh',
        url: 'https://example.com/bo-xanh',
        award: 'Giải Ba',
        summary: 'Đèn ngủ ghép từ bo mạch điện thoại hỏng.',
      },
    ],
    entrants: [],
  },
  'ht-test-1': {
    assessment: {
      eligibility,
      reviewed: true,
      groups: {
        OC: [two, two],
        AQ: [three, two],
        JQ: [two, three],
        SC: [two, two],
        EI: [two, three],
      },
    },
    experts: [],
    reviews: [],
    products: [],
    entrants: [],
  },
};
