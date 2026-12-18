import type { Assessment } from './scoring';

// OOPS!_Tiêu chí xét O-Rank.pdf — p. 1 eligibility, p. 2 OC/AQ/JQ, p. 3 SC/EI.
// SHA-256 e2db8f7f5ab82727ef4773270152fa7813ff130bf37260ee94b1a7f22cfc89b1
// Vietnamese follows the PDF. English is a translation for the interface.
type Label = { vi: string; en: string };
type CriterionText = Label & {
  indicators: readonly [Label, Label, Label, Label];
};

export const gateNames = [
  {
    vi: 'Danh tính và trách nhiệm BTC được xác minh.',
    en: 'The organizer’s identity and responsibilities have been verified.',
  },
  {
    vi: 'Mục tiêu, phạm vi chuyên môn rõ ràng.',
    en: 'The objectives and subject area are clearly defined.',
  },
  {
    vi: 'Thông tin, chi phí và quyền lợi công khai.',
    en: 'Competition details, costs and benefits are public.',
  },
  {
    vi: 'Có quy chế chấm thi và công nhận kết quả.',
    en: 'Rules govern scoring and the recognition of results.',
  },
  {
    vi: 'Có quy định liêm chính và xử lý vi phạm.',
    en: 'Rules cover integrity and how to handle violations.',
  },
  {
    vi: 'Có hồ sơ, dữ liệu thực tế để kiểm chứng.',
    en: 'Records and actual data are available for verification.',
  },
] as const satisfies readonly [Label, Label, Label, Label, Label, Label];

export const criteria = {
  OC: [
    {
      vi: 'Năng lực BTC',
      en: 'Organizer capacity',
      indicators: [
        {
          vi: 'Cơ cấu, phân công rõ ràng.',
          en: 'The structure and division of responsibilities are clear.',
        },
        {
          vi: 'Nhân sự chuyên môn phù hợp.',
          en: 'Staff have the relevant expertise.',
        },
        {
          vi: 'Có kế hoạch và nguồn lực.',
          en: 'A plan and resources are in place.',
        },
        {
          vi: 'Có kinh nghiệm tổ chức hoặc chuyên môn.',
          en: 'The organizer has experience running events or working in the field.',
        },
      ],
    },
    {
      vi: 'Uy tín BTC và cuộc thi',
      en: 'Reputation of the organizer and competition',
      indicators: [
        {
          vi: 'Lịch sử hoạt động được xác thực.',
          en: 'The track record has been verified.',
        },
        {
          vi: 'Kết quả kỳ trước hoặc hoạt động tương đương.',
          en: 'Results from a prior edition or a comparable activity are available.',
        },
        {
          vi: 'Ghi nhận từ bên độc lập.',
          en: 'There is independent recognition.',
        },
        {
          vi: 'Thực hiện cam kết các kỳ trước.',
          en: 'Commitments from previous editions were fulfilled.',
        },
      ],
    },
  ],
  AQ: [
    {
      vi: 'Nội dung và đề thi',
      en: 'Content and tasks',
      indicators: [
        {
          vi: 'Phù hợp mục tiêu và đối tượng.',
          en: 'The tasks suit the objectives and intended audience.',
        },
        {
          vi: 'Yêu cầu vận dụng kiến thức.',
          en: 'Entrants must apply their knowledge.',
        },
        {
          vi: 'Phân hóa năng lực theo cấp độ.',
          en: 'Tasks distinguish between skill levels.',
        },
        {
          vi: 'Yêu cầu phân tích, sáng tạo hoặc giải quyết vấn đề.',
          en: 'Tasks require analysis, creativity or problem solving.',
        },
      ],
    },
    {
      vi: 'Phương pháp chấm',
      en: 'Scoring method',
      indicators: [
        {
          vi: 'Tiêu chí chấm phù hợp mục tiêu.',
          en: 'Scoring criteria match the objectives.',
        },
        {
          vi: 'Có thang điểm và quy tắc rõ ràng.',
          en: 'The scoring scale and rules are clear.',
        },
        {
          vi: 'Có hướng dẫn chấm hoặc đáp án chuẩn.',
          en: 'Scoring guidelines or an answer key are available.',
        },
        {
          vi: 'Có hồ sơ áp dụng nhất quán.',
          en: 'Records show consistent application.',
        },
      ],
    },
  ],
  JQ: [
    {
      vi: 'Năng lực giám khảo',
      en: 'Judge qualifications',
      indicators: [
        {
          vi: 'Danh tính, hồ sơ được xác minh.',
          en: 'Judges’ identities and profiles have been verified.',
        },
        {
          vi: 'Chuyên môn phù hợp lĩnh vực thi.',
          en: 'Judges have expertise in the competition field.',
        },
        {
          vi: 'Thành tích nghiên cứu/thực hành liên quan.',
          en: 'Judges have relevant achievements in research or practice.',
        },
        {
          vi: 'Hội đồng bao quát nội dung thi.',
          en: 'The panel covers all competition topics.',
        },
      ],
    },
    {
      vi: 'Độc lập và công bằng',
      en: 'Independence and fairness',
      indicators: [
        {
          vi: 'Kiểm soát xung đột lợi ích.',
          en: 'Conflicts of interest are managed.',
        },
        {
          vi: 'Phòng chống gian lận, đạo văn, can thiệp.',
          en: 'Safeguards address cheating, plagiarism and interference.',
        },
        {
          vi: 'Chấm độc lập/đối chiếu điểm/hệ thống.',
          en: 'Independent judging / score cross-checks / scoring system.',
        },
        {
          vi: 'Có cơ chế khiếu nại và rà soát.',
          en: 'An appeals and review process is in place.',
        },
      ],
    },
  ],
  SC: [
    {
      vi: 'Quy mô và phạm vi',
      en: 'Scale and reach',
      indicators: [
        {
          vi: 'Số lượng tham dự được xác thực.',
          en: 'Participation figures have been verified.',
        },
        {
          vi: 'Đạt mục tiêu quy mô công bố trước.',
          en: 'Participation met the previously announced target.',
        },
        {
          vi: 'Tiếp cận đúng đối tượng mục tiêu.',
          en: 'The competition reached its intended audience.',
        },
        {
          vi: 'Đạt mốc quy mô của cuộc thi tương đương.',
          en: 'Participation met the benchmark for a comparable competition.',
        },
      ],
    },
    {
      vi: 'Tính chọn lọc',
      en: 'Selectivity',
      indicators: [
        {
          vi: 'Số đội hợp lệ, kết quả xác thực.',
          en: 'The number of eligible teams and the results have been verified.',
        },
        {
          vi: 'Tuyển chọn theo chuẩn chuyên môn.',
          en: 'Selection follows standards in the field.',
        },
        {
          vi: 'Kết quả phân hóa năng lực.',
          en: 'Results distinguish between levels of ability.',
        },
        {
          vi: 'Tỷ lệ chọn/phân bố điểm phù hợp cấp độ.',
          en: 'The selection rate or score distribution suits the competition level.',
        },
      ],
    },
  ],
  EI: [
    {
      vi: 'Chất lượng tổ chức',
      en: 'Quality of organization',
      indicators: [
        {
          vi: 'Đúng lịch hoặc báo thay đổi kịp thời.',
          en: 'The schedule was followed or changes were announced promptly.',
        },
        {
          vi: 'Thông tin rõ ràng, nhất quán.',
          en: 'Information is clear and consistent.',
        },
        {
          vi: 'Thực hiện đầy đủ cam kết, quyền lợi.',
          en: 'All commitments were fulfilled and benefits delivered.',
        },
        {
          vi: 'Xử lý vấn đề và phản hồi.',
          en: 'The organizer addresses issues and feedback.',
        },
      ],
    },
    {
      vi: 'Giá trị phát triển năng lực',
      en: 'Value for skill development',
      indicators: [
        {
          vi: 'Có sản phẩm thể hiện năng lực.',
          en: 'Entrants’ work demonstrates their skills.',
        },
        {
          vi: 'Có phản hồi chuyên môn hoặc đáp án.',
          en: 'Expert feedback or answers are available.',
        },
        {
          vi: 'Thành tích được xác minh.',
          en: 'Achievements have been verified.',
        },
        {
          vi: 'Có minh chứng lợi ích/ứng dụng sau thi.',
          en: 'There is evidence of benefits or practical use after the competition.',
        },
      ],
    },
  ],
} as const satisfies Record<
  keyof Assessment['groups'],
  readonly [CriterionText, CriterionText]
>;
