import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { actions, useStore } from '../../lib/store';
import NotFound from '../../pages/NotFound';
import { courses, lessonKey, topics } from './courses';
import { quizScore, quizzes } from './quizzes';
import StudyQuiz from './StudyQuiz';
import './study.css';

export default function StudyCourse() {
  const { courseId, lessonId } = useParams();
  const lang = useStore((s) => s.lang);
  const completed = useStore((s) => s.completedLessons);
  const quizAnswers = useStore((s) => s.quizAnswers);
  const vi = lang === 'vi';
  const course = courses.find(({ id }) => id === courseId);
  if (!course) return <NotFound />;

  const isComplete = (id: string) =>
    completed.includes(lessonKey(course.id, id));
  const lesson = course.lessons.find(({ id }) => id === lessonId);
  const inQuiz = lessonId === 'quiz';
  if (lessonId && !lesson && !inQuiz) return <NotFound />;

  const base = '/study/' + course.id;
  const quizPath = base + '/quiz';
  const quizTitle = vi ? 'Bài test cuối khóa' : 'Final quiz';
  const score = quizScore(course.id, quizAnswers[course.id]);
  const questionCount = quizzes[course.id].length;
  const done = course.lessons.filter(({ id }) => isComplete(id)).length;
  const upcoming = course.lessons.find(({ id }) => !isComplete(id));
  const next = lesson && course.lessons[course.lessons.indexOf(lesson) + 1];
  const doneText = vi ? 'bài đã hoàn thành' : 'lessons complete';

  return (
    <div className={`study study-course study-${course.topic}`}>
      <Link className="study-text-link" to={lessonId ? base : '/study'}>
        <ArrowLeft size={17} />{' '}
        {lessonId
          ? vi
            ? 'Tổng quan khóa học'
            : 'Course overview'
          : vi
            ? 'Tất cả khóa học'
            : 'All courses'}
      </Link>
      <div className="study-course-layout">
        <section className="study-reading">
          <p className="study-topic">
            {lessonId ? course.title[lang] : topics[course.topic][lang]}
          </p>
          <h1>{inQuiz ? quizTitle : (lesson ?? course).title[lang]}</h1>
          {inQuiz ? (
            <StudyQuiz key={course.id} courseId={course.id} overview={base} />
          ) : lesson ? (
            <>
              <p className="study-duration">
                <Clock size={16} /> {lesson.minutes} {vi ? 'phút' : 'min'}
              </p>
              <p>{lesson.guidance[lang]}</p>
              <section className="study-practice">
                <h2>{vi ? 'Bài thực hành' : 'Practice'}</h2>
                <p>{lesson.practice[lang]}</p>
              </section>
              <div className="study-actions">
                <button
                  className={
                    isComplete(lesson.id) ? 'study-secondary' : 'study-primary'
                  }
                  type="button"
                  aria-pressed={isComplete(lesson.id)}
                  onClick={() =>
                    actions.setLessonComplete(
                      lessonKey(course.id, lesson.id),
                      !isComplete(lesson.id),
                    )
                  }
                >
                  <CheckCircle2 size={18} />{' '}
                  {vi ? 'Đánh dấu hoàn thành' : 'Mark complete'}
                </button>
                <Link
                  className="study-text-link"
                  to={next ? `${base}/${next.id}` : quizPath}
                >
                  {next ? (vi ? 'Bài tiếp theo' : 'Next lesson') : quizTitle}
                  <ArrowRight size={17} />
                </Link>
              </div>
            </>
          ) : (
            <>
              <p>{course.summary[lang]}</p>
              <section className="study-practice">
                <h2>{vi ? 'Đầu ra của khóa học' : 'What you’ll make'}</h2>
                <p>{course.outcome[lang]}</p>
              </section>
              <Link
                className="study-primary"
                to={upcoming ? `${base}/${upcoming.id}` : quizPath}
              >
                {upcoming
                  ? done > 0
                    ? vi
                      ? 'Tiếp tục học'
                      : 'Continue learning'
                    : vi
                      ? 'Bắt đầu học'
                      : 'Start learning'
                  : score === null
                    ? quizTitle
                    : vi
                      ? 'Xem kết quả bài test'
                      : 'View quiz results'}{' '}
                <ArrowRight size={17} />
              </Link>
            </>
          )}
        </section>
        <aside
          className="study-syllabus"
          aria-labelledby="study-lesson-heading"
        >
          <h2 id="study-lesson-heading">
            <BookOpen size={18} />{' '}
            {vi ? 'Nội dung khóa học' : 'Course syllabus'}
          </h2>
          <p role="status">
            {done}/{course.lessons.length} {doneText}
            {done === course.lessons.length &&
              score !== null &&
              (vi ? ' · Đã hoàn thành khóa học' : ' · Course complete')}
          </p>
          <progress
            value={done + Number(score !== null)}
            max={course.lessons.length + 1}
            aria-label={vi ? 'Tiến độ khóa học' : 'Course progress'}
          />
          <ol>
            {course.lessons.map((item) => {
              const Status = isComplete(item.id) ? CheckCircle2 : Circle;
              return (
                <li key={item.id}>
                  <Link
                    to={`${base}/${item.id}`}
                    aria-current={lessonId === item.id ? 'page' : undefined}
                  >
                    <Status
                      size={18}
                      aria-hidden="true"
                      className={isComplete(item.id) ? 'study-complete' : ''}
                    />
                    <span>
                      {item.title[lang]}
                      <small>
                        {item.minutes} {vi ? 'phút' : 'min'}
                        {isComplete(item.id) &&
                          (vi ? ' · Đã hoàn thành' : ' · Complete')}
                      </small>
                    </span>
                  </Link>
                </li>
              );
            })}
            <li>
              <Link to={quizPath} aria-current={inQuiz ? 'page' : undefined}>
                {score === null ? (
                  <Circle size={18} aria-hidden="true" />
                ) : (
                  <CheckCircle2
                    size={18}
                    aria-hidden="true"
                    className="study-complete"
                  />
                )}
                <span>
                  {quizTitle}
                  <small>
                    {score === null
                      ? vi
                        ? `${questionCount} câu`
                        : `${questionCount} questions`
                      : vi
                        ? `${score}/${questionCount} câu đúng`
                        : `${score}/${questionCount} correct`}
                  </small>
                </span>
              </Link>
            </li>
          </ol>
        </aside>
      </div>
    </div>
  );
}
