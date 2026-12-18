type Copy = { vi: string; en: string };

type Lesson = {
  id: string;
  title: Copy;
  minutes: number;
  guidance: Copy;
  practice: Copy;
};

export type CourseId =
  'pitching' | 'presentation' | 'ci-cd' | 'deploy' | 'mvp' | 'judge-qa';

export type Course = {
  id: CourseId;
  topic: 'pitch' | 'build' | 'product';
  title: Copy;
  summary: Copy;
  outcome: Copy;
  lessons: Lesson[];
};

export const topics = {
  pitch: { vi: 'Pitching & trình bày', en: 'Pitching & presenting' },
  build: { vi: 'Kỹ thuật & triển khai', en: 'Engineering & deployment' },
  product: { vi: 'Sản phẩm & startup', en: 'Product & startup' },
};

export const courses: Course[] = [
  {
    id: 'pitching',
    topic: 'pitch',
    title: { vi: 'Pitching trong 3 phút', en: 'Pitching in 3 minutes' },
    summary: {
      vi: 'Kể câu chuyện sản phẩm ngắn gọn để ban giám khảo nhớ đúng điều quan trọng.',
      en: 'Tell a concise product story that leaves judges with the right takeaway.',
    },
    outcome: {
      vi: 'Một kịch bản pitch 3 phút.',
      en: 'A three-minute pitch script.',
    },
    lessons: [
      {
        id: 'story',
        title: {
          vi: 'Viết câu chuyện theo vấn đề',
          en: 'Frame the problem as a story',
        },
        minutes: 10,
        guidance: {
          vi: 'Mở đầu bằng một người dùng cụ thể, việc họ đang làm và điểm mắc kẹt. Nêu một quan sát thực tế, rồi dùng một câu để giải thích sản phẩm giúp họ đạt kết quả gì. Ví dụ: “Đội tình nguyện mất hai giờ để gom lịch rảnh qua tin nhắn. Công cụ của tụi mình tìm ca có đủ người từ một biểu mẫu duy nhất.”',
          en: 'Start with a specific user, the task they are doing, and where they get stuck. Use one real observation, then explain the outcome your product enables in a sentence. Example: “Volunteer leads spend two hours collecting availability in chat. Our tool finds shifts with enough volunteers from one form.”',
        },
        practice: {
          vi: 'Viết ba câu mở đầu cho dự án của đội. Đọc cho một người chưa biết dự án và nhờ họ nhắc lại người dùng, vấn đề và lợi ích.',
          en: 'Write three opening sentences for your team’s project. Read them to someone new to the project and ask them to repeat the user, problem, and benefit.',
        },
      },
      {
        id: 'timed-pitch',
        title: {
          vi: 'Chia thời gian và tập pitch',
          en: 'Time and rehearse the pitch',
        },
        minutes: 15,
        guidance: {
          vi: 'Thử chia 180 giây thành 35 giây cho vấn đề, 35 giây cho giải pháp, 70 giây cho demo, 25 giây cho bằng chứng và 15 giây cho câu kết. Dùng một câu chuyển tiếp trước demo để khán giả biết họ sắp thấy kết quả gì.',
          en: 'Try splitting 180 seconds into 35 for the problem, 35 for the solution, 70 for the demo, 25 for evidence, and 15 for the closing ask. Use one transition before the demo so the audience knows what outcome to look for.',
        },
        practice: {
          vi: 'Quay một lượt pitch. Nếu quá giờ, cắt chi tiết thừa và tập lại. Nhờ một đồng đội chỉ ra phần họ thấy khó hiểu.',
          en: 'Record one pitch. If it runs long, cut low-priority details and rehearse again. Ask a teammate where they got lost.',
        },
      },
    ],
  },
  {
    id: 'presentation',
    topic: 'pitch',
    title: { vi: 'Slide deck & demo live', en: 'Slide decks & live demos' },
    summary: {
      vi: 'Dựng slide dễ theo dõi và chuẩn bị một lượt demo có phương án dự phòng.',
      en: 'Build a clear deck and plan a focused demo with a backup.',
    },
    outcome: {
      vi: 'Một slide deck và checklist demo.',
      en: 'A slide deck and a demo checklist.',
    },
    lessons: [
      {
        id: 'slides',
        title: {
          vi: 'Thiết kế slide theo thông điệp',
          en: 'Build slides around takeaways',
        },
        minutes: 12,
        guidance: {
          vi: 'Mỗi slide cần một thông điệp có thể đọc thành câu. Thay tiêu đề “Giải pháp” bằng “Trưởng nhóm chốt lịch trong một màn hình”, rồi dùng một ảnh chụp có chú thích để chứng minh. Dùng cùng một hệ phân cấp chữ và thử đọc deck từ cuối phòng.',
          en: 'Give each slide one takeaway you can say as a sentence. Replace “Solution” with “Team leads finalize schedules on one screen,” then prove it with one annotated screenshot. Use a consistent type hierarchy and test readability from the back of the room.',
        },
        practice: {
          vi: 'Dựng năm slide gồm vấn đề, đối tượng, giải pháp, bằng chứng và bước tiếp theo. Nhờ một người đọc riêng phần tiêu đề rồi kể lại câu chuyện.',
          en: 'Draft five slides for the problem, audience, solution, evidence, and next step. Ask someone to read just the titles and retell the story.',
        },
      },
      {
        id: 'live-demo',
        title: {
          vi: 'Chạy thử demo và phương án dự phòng',
          en: 'Rehearse the demo and its backup',
        },
        minutes: 15,
        guidance: {
          vi: 'Chọn một luồng chính và chuẩn bị tài khoản, dữ liệu mẫu, trạng thái khởi đầu và kết quả mong đợi. Chạy thử ở đúng độ phân giải trình chiếu. Quay video dự phòng của cùng luồng và lưu một bản xem được khi mất mạng.',
          en: 'Choose one primary flow and prepare the account, sample data, starting state, and expected result. Rehearse at the presentation resolution. Record the same flow and keep an offline copy.',
        },
        practice: {
          vi: 'Chạy demo một lượt, sau đó ngắt mạng và tập chuyển sang video hoặc ảnh dự phòng. Ghi lại câu dẫn để người nghe theo kịp.',
          en: 'Run the demo once, then disconnect from the network and practice switching to the backup video or screenshots. Write the transition you will say aloud.',
        },
      },
    ],
  },
  {
    id: 'ci-cd',
    topic: 'build',
    title: { vi: 'CI/CD với GitHub Actions', en: 'CI/CD with GitHub Actions' },
    summary: {
      vi: 'Tự động kiểm tra pull request và tạo bản build có thể lặp lại cho cả đội.',
      en: 'Automate pull request checks and produce repeatable builds for your team.',
    },
    outcome: {
      vi: 'Một workflow kiểm tra và build.',
      en: 'A workflow that checks and builds the project.',
    },
    lessons: [
      {
        id: 'pull-request-checks',
        title: {
          vi: 'Đặt kiểm tra trên pull request',
          en: 'Add pull request checks',
        },
        minutes: 20,
        guidance: {
          vi: 'Tạo workflow trong .github/workflows/ và dùng sự kiện pull_request. Trong một job, lấy mã nguồn, thiết lập phiên bản runtime của dự án, cài dependency từ lockfile, rồi chạy đúng các lệnh kiểm tra của repo. Với dự án npm, ví dụ là npm ci, npm test và npm run build nếu repo có các script tương ứng.',
          en: 'Create a workflow in .github/workflows/ using the pull_request event. In one job, check out the code, set the project’s runtime version, install from the lockfile, and run the repository checks. For an npm project, these might be npm ci, npm test, and npm run build if the scripts exist.',
        },
        practice: {
          vi: 'Mở PR thử nghiệm với một test thất bại. Đọc log để tìm bước lỗi, sửa test hoặc mã nguồn rồi xác nhận workflow chuyển xanh.',
          en: 'Open a test PR with a failing test. Identify the failing step in the logs, fix the test or source, and verify that the workflow passes.',
        },
      },
      {
        id: 'build-to-release',
        title: { vi: 'Bàn giao bản build', en: 'Hand off a build for release' },
        minutes: 15,
        guidance: {
          vi: 'Giữ bước xuất bản sau các bước kiểm tra. Gắn SHA của commit với bản build để truy lại mã nguồn khi demo gặp lỗi. Kiểm tra đầu ra trong môi trường preview rồi ghi rõ commit nào đội sẽ mang đi trình diễn.',
          en: 'Place publication after the checks. Associate the commit SHA with the build so the team can trace demo failures back to source. Check the output in a preview environment and record the commit you will present.',
        },
        practice: {
          vi: 'Bàn giao bản build từ một workflow thành công cho đồng đội. Nhờ họ xác nhận họ tìm được commit và mở được đầu ra.',
          en: 'Hand a build from a successful workflow to a teammate. Ask them to verify that they can locate its commit and open its output.',
        },
      },
    ],
  },
  {
    id: 'deploy',
    topic: 'build',
    title: {
      vi: 'Deploy sản phẩm để chấm thi',
      en: 'Deploy a product judges can use',
    },
    summary: {
      vi: 'Đưa MVP lên một URL chia sẻ được và kiểm tra trải nghiệm từ phía ban giám khảo.',
      en: 'Put your MVP at a shareable URL and check it from the judges’ perspective.',
    },
    outcome: { vi: 'Một URL demo đã chạy thử.', en: 'A tested demo URL.' },
    lessons: [
      {
        id: 'preview',
        title: {
          vi: 'Tạo bản triển khai preview',
          en: 'Create a preview deployment',
        },
        minutes: 20,
        guidance: {
          vi: 'Với một frontend tĩnh, xác định lệnh build và thư mục đầu ra rồi cấu hình chúng trên dịch vụ hosting. Ví dụ, Vite thường dùng npm run build và thư mục dist. Nếu dùng client-side routing, cấu hình fallback về index.html để đường dẫn con mở trực tiếp được. Giữ thông tin riêng tư trong cấu hình phía máy chủ.',
          en: 'For a static frontend, identify the build command and output directory, then configure them on your host. For Vite those are commonly npm run build and dist. For client-side routing, configure an index.html fallback so deep links open directly. Keep private credentials in server-side configuration.',
        },
        practice: {
          vi: 'Triển khai một commit lên preview. Mở URL gốc và tải lại một đường dẫn con bằng cửa sổ ẩn danh.',
          en: 'Deploy one commit to preview. Open the root URL and reload a deep link in an incognito window.',
        },
      },
      {
        id: 'judge-check',
        title: {
          vi: 'Kiểm tra và bàn giao URL demo',
          en: 'Verify and hand off the demo URL',
        },
        minutes: 15,
        guidance: {
          vi: 'Kiểm tra từ trình duyệt mới để phát hiện lỗi quyền truy cập, trang trắng và cấu hình thiếu. Chạy một luồng chính bằng dữ liệu mẫu. Ghi lại URL, commit, cách vào demo và bản triển khai đã chạy ổn gần nhất.',
          en: 'Check from a clean browser to catch access errors, blank screens, and missing configuration. Run a primary flow with sample data. Record the URL, commit, demo instructions, and last known good deployment.',
        },
        practice: {
          vi: 'Gửi URL và hướng dẫn ngắn cho một người ngoài đội. Nhờ họ chạy luồng chính rồi ghi lại lỗi hoặc đoạn khiến họ bối rối.',
          en: 'Send the URL and short instructions to someone outside the team. Ask them to run the primary flow and report errors or confusing steps.',
        },
      },
    ],
  },
  {
    id: 'mvp',
    topic: 'product',
    title: {
      vi: 'Chốt phạm vi MVP trong 48 giờ',
      en: 'Scope an MVP in 48 hours',
    },
    summary: {
      vi: 'Chọn một nhóm người dùng, kiểm chứng vấn đề và chốt luồng sản phẩm cốt lõi.',
      en: 'Choose a user group, validate the problem, and scope a core product flow.',
    },
    outcome: {
      vi: 'Một bản phạm vi MVP cho cả đội.',
      en: 'An MVP scope the team can build from.',
    },
    lessons: [
      {
        id: 'discovery',
        title: {
          vi: 'Phỏng vấn người dùng nhanh',
          en: 'Run quick user interviews',
        },
        minutes: 15,
        guidance: {
          vi: 'Hỏi về lần gần nhất người dùng gặp vấn đề, cách họ xử lý và thời gian họ mất. Ghi nguyên văn những chỗ họ phải làm vòng. Tách lời kể đã nghe khỏi các giả thuyết đội cần kiểm tra.',
          en: 'Ask about the last time the problem occurred, how the user handled it, and how long it took. Capture their workarounds in their own words. Separate what you heard from the assumptions the team still needs to test.',
        },
        practice: {
          vi: 'Phỏng vấn hai người có cùng vai trò. Ghi hai điểm mắc kẹt lặp lại và chọn một vấn đề đội có thể xử lý trong thời gian thi.',
          en: 'Interview two people in the same role. Note two recurring friction points and pick a problem you can tackle during the event.',
        },
      },
      {
        id: 'scope',
        title: {
          vi: 'Chọn luồng có thể demo',
          en: 'Choose a flow you can demo',
        },
        minutes: 15,
        guidance: {
          vi: 'Viết luồng từ tình huống ban đầu đến kết quả người dùng cần. Chọn lát cắt nhỏ nhất đi hết luồng, giao mỗi phần cho một người và đặt mốc ghép thử sớm. Dành thời gian riêng cho deploy và tập trình bày.',
          en: 'Write the flow from the starting situation to the outcome the user needs. Choose the smallest slice that delivers it, assign owners, and set an early integration checkpoint. Reserve time to deploy and rehearse.',
        },
        practice: {
          vi: 'Vẽ luồng ba đến năm bước. Chốt đầu ra demo cuối, tiêu chí chấp nhận và phần sẽ cắt nếu đội trễ mốc.',
          en: 'Sketch a three- to five-step flow. Agree on the final demo output, its acceptance criteria, and what you will cut if you miss a checkpoint.',
        },
      },
    ],
  },
  {
    id: 'judge-qa',
    topic: 'pitch',
    title: { vi: 'Đối đáp với ban giám khảo', en: 'Handle judges’ Q&A' },
    summary: {
      vi: 'Chuẩn bị câu trả lời có bằng chứng và tập phản hồi trong một buổi chấm thử.',
      en: 'Prepare evidence-backed answers and practice in a mock judging session.',
    },
    outcome: {
      vi: 'Một bộ câu hỏi và câu trả lời của đội.',
      en: 'A set of questions and team answers.',
    },
    lessons: [
      {
        id: 'evidence',
        title: {
          vi: 'Nối câu trả lời với bằng chứng',
          en: 'Tie answers to evidence',
        },
        minutes: 12,
        guidance: {
          vi: 'Đi từ tiêu chí chấm để liệt kê câu hỏi về tác động, khác biệt, kỹ thuật và khả năng triển khai. Bắt đầu mỗi câu trả lời bằng ý chính, thêm dữ liệu quan sát được và nói rõ giới hạn. Với giả thuyết, nêu cách đội sẽ kiểm chứng.',
          en: 'Use the rubric to list questions about impact, differentiation, engineering, and feasibility. Start each answer with the main point, add your observations, and state their limits. For an assumption, explain how the team would test it.',
        },
        practice: {
          vi: 'Viết câu trả lời 30 giây cho ba câu hỏi khó nhất. Kèm theo một hình ảnh, số liệu hoặc kết quả thử nghiệm nếu đội có.',
          en: 'Write a 30-second answer for the three hardest questions. Add a screenshot, metric, or test result wherever you have one.',
        },
      },
      {
        id: 'mock-judging',
        title: {
          vi: 'Tập chấm thử cùng đồng đội',
          en: 'Run a mock judging session',
        },
        minutes: 15,
        guidance: {
          vi: 'Nhờ một người đóng vai giám khảo và đặt câu hỏi nối tiếp. Phân vai người trả lời chính cho sản phẩm và kỹ thuật. Sau buổi tập, đánh dấu các câu bị dài, thiếu bằng chứng hoặc giải thích chưa rõ.',
          en: 'Ask someone to play the judge and ask follow-up questions. Assign primary responders for product and engineering. After practice, flag long answers, missing evidence, and unclear explanations.',
        },
        practice: {
          vi: 'Tổ chức năm phút hỏi đáp, rồi sửa hai câu trả lời yếu nhất và tập lại với đồng hồ.',
          en: 'Run five minutes of Q&A, then revise the two weakest answers and practice them again with a timer.',
        },
      },
    ],
  },
];

export const lessonKey = (courseId: string, lessonId: string) =>
  courseId + '/' + lessonId;
