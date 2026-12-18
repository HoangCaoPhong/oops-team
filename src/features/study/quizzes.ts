import type { CourseId } from './courses';

type Translation = readonly [vi: string, en: string];

type Question = {
  prompt: Translation;
  choices: readonly [Translation, Translation, Translation];
  correct: 0 | 1 | 2;
  explanation: Translation;
};

export const quizzes: Record<CourseId, readonly Question[]> = {
  pitching: [
    {
      prompt: [
        'Mở đầu nào giúp giám khảo hiểu ngay vấn đề?',
        'Which opening helps judges understand the problem right away?',
      ],
      choices: [
        [
          'Liệt kê framework và thư viện của đội.',
          'List the team’s frameworks and libraries.',
        ],
        [
          'Kể một tình huống thực tế của một người dùng cụ thể.',
          'Describe a real situation faced by a specific user.',
        ],
        [
          'Giới thiệu logo và tên từng tính năng.',
          'Introduce the logo and name every feature.',
        ],
      ],
      correct: 1,
      explanation: [
        'Một tình huống cụ thể làm rõ ai gặp vấn đề, họ đang làm gì và mắc kẹt ở đâu.',
        'A concrete situation makes clear who has the problem, what they are doing, and where they get stuck.',
      ],
    },
    {
      prompt: [
        'Pitch thử dài 3 phút 25 giây. Bạn nên làm gì?',
        'Your practice pitch runs 3 minutes and 25 seconds. What should you do?',
      ],
      choices: [
        [
          'Cắt chi tiết ít quan trọng rồi bấm giờ lại.',
          'Cut low-priority details and time another run.',
        ],
        ['Đọc toàn bộ kịch bản nhanh hơn.', 'Read the whole script faster.'],
        [
          'Giữ nguyên và nói hết giờ thì bỏ phần còn lại.',
          'Keep the script and stop wherever time runs out.',
        ],
      ],
      correct: 0,
      explanation: [
        'Cắt chi tiết thừa giúp giữ nhịp nói tự nhiên và vẫn dành thời gian cho demo, bằng chứng và câu kết.',
        'Cutting low-priority details preserves a natural pace and leaves room for the demo, evidence, and closing.',
      ],
    },
    {
      prompt: [
        'Câu chuyển tiếp nào phù hợp nhất trước khi trình diễn demo?',
        'Which transition works best before a product demo?',
      ],
      choices: [
        ['“Tiếp theo là phần demo.”', '“Next up is the demo.”'],
        [
          '“Ứng dụng có rất nhiều màn hình.”',
          '“The app has a lot of screens.”',
        ],
        [
          '“Hãy xem cách trưởng nhóm chốt ca trực từ một biểu mẫu.”',
          '“Watch how a team lead fills a shift from one form.”',
        ],
      ],
      correct: 2,
      explanation: [
        'Nêu trước kết quả cụ thể để người nghe biết cần theo dõi điều gì trong demo.',
        'Name a concrete outcome so the audience knows what to look for in the demo.',
      ],
    },
  ],
  presentation: [
    {
      prompt: [
        'Tiêu đề nào truyền đạt rõ nhất thông điệp của slide?',
        'Which title best communicates the slide’s takeaway?',
      ],
      choices: [
        ['“Tính năng”', '“Features”'],
        ['“Màn hình số 3”', '“Screen 3”'],
        [
          '“Trưởng nhóm chốt lịch trong một màn hình”',
          '“Team leads finalize schedules on one screen”',
        ],
      ],
      correct: 2,
      explanation: [
        'Tiêu đề nói rõ kết quả người dùng đạt được. Ảnh chụp có chú thích có thể minh họa kết quả đó.',
        'The title states a user outcome, which an annotated screenshot can demonstrate.',
      ],
    },
    {
      prompt: [
        'Đội nên chuẩn bị gì để demo được khi mất mạng?',
        'What should the team prepare in case the network goes down?',
      ],
      choices: [
        [
          'Một link tới cùng bản demo trên một tên miền khác.',
          'A link to the same demo on another domain.',
        ],
        [
          'Video của cùng luồng demo, lưu sẵn để mở offline.',
          'An offline recording of the same demo flow.',
        ],
        [
          'Một bản deck có thêm toàn bộ sơ đồ kiến trúc.',
          'A deck with the full architecture diagram added.',
        ],
      ],
      correct: 1,
      explanation: [
        'Video offline cho phép bạn trình bày đúng luồng và kết quả đã chuẩn bị ngay cả khi không vào được mạng.',
        'An offline recording lets you show the planned flow and outcome even when the network is unavailable.',
      ],
    },
    {
      prompt: [
        'Bước nào giúp kiểm tra khả năng đọc slide tại địa điểm thi?',
        'How should you test whether the slides will be readable at the event?',
      ],
      choices: [
        [
          'Trình chiếu ở đúng độ phân giải rồi đọc thử từ cuối phòng.',
          'Present at the target resolution and try reading from the back of the room.',
        ],
        [
          'Chỉ zoom lớn từng slide trên máy làm deck.',
          'Only zoom into each slide on the author’s laptop.',
        ],
        [
          'Đếm số slide và giữ dưới mười trang.',
          'Count the slides and keep the deck under ten.',
        ],
      ],
      correct: 0,
      explanation: [
        'Độ phân giải và khoảng cách xem thực tế giúp phát hiện lỗi cỡ chữ và bố cục.',
        'The real resolution and viewing distance reveal typography and layout problems.',
      ],
    },
  ],
  'ci-cd': [
    {
      prompt: [
        'Sự kiện nào chạy kiểm tra khi mở hoặc cập nhật pull request?',
        'Which event runs checks when a pull request is opened or updated?',
      ],
      choices: [
        ['pull_request', 'pull_request'],
        ['workflow_dispatch', 'workflow_dispatch'],
        ['release', 'release'],
      ],
      correct: 0,
      explanation: [
        'pull_request phù hợp để kiểm tra thay đổi trước khi merge.',
        'The pull_request event is suitable for checking changes before merge.',
      ],
    },
    {
      prompt: [
        'Với repo npm đã commit lockfile, lệnh nào phù hợp cho bước cài dependency trong CI?',
        'For an npm repo with a committed lockfile, which command is suitable for dependency installation in CI?',
      ],
      choices: [
        ['npm update', 'npm update'],
        ['npm run build', 'npm run build'],
        ['npm ci', 'npm ci'],
      ],
      correct: 2,
      explanation: [
        'npm ci cài từ lockfile và báo lỗi nếu lockfile lệch với package.json.',
        'npm ci installs from the lockfile and fails if it is out of sync with package.json.',
      ],
    },
    {
      prompt: [
        'Thông tin nào truy ngược được bản build demo về đúng mã nguồn?',
        'What can trace a demo build back to its exact source?',
      ],
      choices: [
        [
          'Tên người tải bản build.',
          'The name of the person who downloaded it.',
        ],
        [
          'SHA của commit dùng để build.',
          'The SHA of the commit used to build it.',
        ],
        ['Tên nhánh hiện tại.', 'The current branch name.'],
      ],
      correct: 1,
      explanation: [
        'SHA xác định commit cụ thể. Tên nhánh có thể trỏ sang commit khác sau lần cập nhật tiếp theo.',
        'A SHA identifies a specific commit. A branch name can point to a different commit after the next update.',
      ],
    },
  ],
  deploy: [
    {
      prompt: [
        'Trang chủ mở được, nhưng tải lại đường dẫn con bị 404. Với SPA tĩnh, nên kiểm tra cấu hình nào?',
        'The homepage works, but reloading a deep link returns 404. What should you check for a static SPA?',
      ],
      choices: [
        [
          'Thêm thời gian cache cho ảnh.',
          'Increase the cache duration for images.',
        ],
        [
          'Cấu hình fallback đường dẫn ứng dụng về index.html.',
          'Configure app routes to fall back to index.html.',
        ],
        ['Đổi màu thanh điều hướng.', 'Change the navigation bar color.'],
      ],
      correct: 1,
      explanation: [
        'Fallback trả về trang ứng dụng để bộ định tuyến phía trình duyệt xử lý đường dẫn con.',
        'The fallback serves the app shell so the browser-side router can handle the deep link.',
      ],
    },
    {
      prompt: [
        'Cách nào kiểm tra URL demo từ góc nhìn của giám khảo?',
        'How can you test the demo URL from a judge’s point of view?',
      ],
      choices: [
        [
          'Mở cửa sổ ẩn danh và chạy luồng chính bằng dữ liệu mẫu.',
          'Open an incognito window and run the main flow with sample data.',
        ],
        [
          'Chỉ mở demo trong trình duyệt đang đăng nhập tài khoản đội.',
          'Only open it in the browser where the team account is signed in.',
        ],
        [
          'Kiểm tra màu trạng thái của bản triển khai trên dashboard.',
          'Check the deployment status color in the dashboard.',
        ],
      ],
      correct: 0,
      explanation: [
        'Trình duyệt mới giúp phát hiện lỗi quyền truy cập và các bước đang phụ thuộc vào phiên đăng nhập của đội.',
        'A clean browser exposes access errors and steps that depend on the team’s existing session.',
      ],
    },
    {
      prompt: [
        'Gói bàn giao nào giúp đồng đội mở và khôi phục demo nhanh?',
        'What handoff helps a teammate open and recover the demo quickly?',
      ],
      choices: [
        [
          'Link repo và tên framework.',
          'The repository link and framework name.',
        ],
        ['Một ảnh chụp trang chủ.', 'A screenshot of the homepage.'],
        [
          'URL, hướng dẫn vào demo, commit và bản triển khai ổn gần nhất.',
          'The URL, demo instructions, commit, and last known good deployment.',
        ],
      ],
      correct: 2,
      explanation: [
        'Các thông tin này cho biết cách vào demo, bản nào đang chạy và bản ổn để quay lại khi có lỗi.',
        'This identifies how to access the demo, what is running, and which working version can be restored.',
      ],
    },
  ],
  mvp: [
    {
      prompt: [
        'Câu hỏi phỏng vấn nào dễ thu được bằng chứng cụ thể nhất?',
        'Which interview question is most likely to produce concrete evidence?',
      ],
      choices: [
        [
          '“Lần gần nhất gặp vấn đề này, bạn đã xử lý thế nào?”',
          '“What did you do the last time this problem happened?”',
        ],
        [
          '“Bạn có thích ý tưởng của đội mình không?”',
          '“Do you like our team’s idea?”',
        ],
        [
          '“Nếu có ứng dụng này thì bạn chắc sẽ dùng, đúng không?”',
          '“You would definitely use this app, right?”',
        ],
      ],
      correct: 0,
      explanation: [
        'Một sự kiện đã xảy ra cho thấy hành vi và cách xử lý thực tế của người dùng.',
        'A past event reveals the user’s actual behavior and workarounds.',
      ],
    },
    {
      prompt: [
        'Trong 48 giờ, nên chọn phạm vi MVP nào?',
        'Which MVP scope fits a 48-hour hackathon?',
      ],
      choices: [
        [
          'Dựng giao diện cho tất cả tính năng đề xuất.',
          'Build screens for every proposed feature.',
        ],
        [
          'Hoàn thiện một luồng nhỏ đưa người dùng tới kết quả cần thiết.',
          'Complete one small flow that delivers the user’s needed outcome.',
        ],
        [
          'Chia từng module cho một người và chờ hết ngày mới ghép.',
          'Assign each module and leave integration until the end.',
        ],
      ],
      correct: 1,
      explanation: [
        'Một luồng đi từ đầu đến cuối cho đội thứ có thể kiểm tra, triển khai và trình diễn.',
        'An end-to-end flow gives the team something it can test, deploy, and demonstrate.',
      ],
    },
    {
      prompt: [
        'Đội có nguy cơ trễ mốc. Việc nào nên quyết định trước?',
        'The team may miss a checkpoint. What should it decide ahead of time?',
      ],
      choices: [
        [
          'Màu đồng phục của từng người.',
          'What color each team member will wear.',
        ],
        [
          'Thêm tính năng để bù cho thời gian đã mất.',
          'Which features to add to make up for lost time.',
        ],
        [
          'Tiêu chí chấp nhận luồng chính và phần có thể cắt.',
          'The acceptance criteria for the main flow and what can be cut.',
        ],
      ],
      correct: 2,
      explanation: [
        'Tiêu chí chấp nhận bảo vệ phần cốt lõi. Hạng mục có thể cắt giúp đội giữ thời gian cho tích hợp và demo.',
        'Acceptance criteria protect the core flow. A cut list preserves time for integration and the demo.',
      ],
    },
  ],
  'judge-qa': [
    {
      prompt: [
        'Giám khảo hỏi vì sao bạn tin sản phẩm giúp tiết kiệm thời gian. Câu trả lời nên có gì?',
        'A judge asks why you believe the product saves time. What should the answer include?',
      ],
      choices: [
        [
          'Một danh sách đầy đủ công nghệ đã dùng.',
          'A complete list of the technologies used.',
        ],
        ['Số lượt xem slide của đội.', 'The view count on the team’s slides.'],
        [
          'Ý chính, kết quả thử đã quan sát và giới hạn của phép thử.',
          'The main claim, observed test results, and their limitations.',
        ],
      ],
      correct: 2,
      explanation: [
        'Dữ liệu liên quan trực tiếp và giới hạn của nó giúp giám khảo đánh giá mức độ đáng tin của kết luận.',
        'Relevant data and its limitations let judges assess how much confidence to put in the claim.',
      ],
    },
    {
      prompt: [
        'Đội chưa có dữ liệu cho một giả thuyết. Nên phản hồi thế nào?',
        'The team has no data for an assumption. How should it respond?',
      ],
      choices: [
        [
          'Nói đây là giả thuyết và mô tả cách đội sẽ kiểm chứng.',
          'Call it an assumption and explain how the team would test it.',
        ],
        [
          'Trình bày giả thuyết như một kết quả đã đo.',
          'Present the assumption as a measured result.',
        ],
        [
          'Đổi chủ đề sang các tính năng còn lại.',
          'Switch the topic to the remaining features.',
        ],
      ],
      correct: 0,
      explanation: [
        'Phân biệt bằng chứng hiện có với điều cần kiểm chứng giúp câu trả lời minh bạch và dễ đánh giá.',
        'Separating existing evidence from what still needs testing makes the answer transparent and assessable.',
      ],
    },
    {
      prompt: [
        'Buổi chấm thử nên kết thúc bằng việc gì?',
        'What should happen at the end of a mock judging session?',
      ],
      choices: [
        [
          'Ghi nhớ nguyên văn câu trả lời đầu tiên.',
          'Memorize the first answer word for word.',
        ],
        [
          'Sửa các câu dài, thiếu bằng chứng hoặc chưa rõ rồi tập lại.',
          'Revise lengthy or unclear answers and those missing evidence, then practice again.',
        ],
        [
          'Bỏ các câu bị hỏi nối tiếp.',
          'Drop questions that prompted follow-ups.',
        ],
      ],
      correct: 1,
      explanation: [
        'Tập lại sau khi sửa giúp kiểm tra câu trả lời có rõ, có căn cứ và vừa thời lượng hay không.',
        'Practicing again tests whether the revised answers are clearer, supported, and within the time limit.',
      ],
    },
  ],
};

export function quizScore(
  course: CourseId,
  answers?: readonly number[],
): number | null {
  const questions = quizzes[course];
  if (
    answers?.length !== questions.length ||
    questions.some((question, index) => {
      const answer = answers[index];
      return !Number.isInteger(answer) || !question.choices[answer];
    })
  )
    return null;
  return questions.filter(
    (question, index) => question.correct === answers[index],
  ).length;
}
