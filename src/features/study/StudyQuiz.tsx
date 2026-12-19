import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { actions, useStore } from '../../lib/store';
import type { CourseId } from './courses';
import { quizScore, quizzes } from './quizzes';

export default function StudyQuiz({
  courseId,
  overview,
}: {
  courseId: CourseId;
  overview: string;
}) {
  const lang = useStore((s) => s.lang);
  const saved = useStore((s) => s.quizAnswers[courseId]);
  const vi = lang === 'vi';
  const languageIndex = vi ? 0 : 1;
  const questions = quizzes[courseId];
  const [draft, setDraft] = useState<number[]>([]);
  const [retaking, setRetaking] = useState(false);
  const score = retaking ? null : quizScore(courseId, saved);
  const result = useRef<HTMLParagraphElement>(null);
  const firstChoice = useRef<HTMLInputElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (score === null ? firstChoice.current : result.current)?.focus();
  }, [retaking, score]);

  if (score !== null && saved) {
    return (
      <>
        <p
          className="study-quiz-score"
          role="status"
          ref={result}
          tabIndex={-1}
        >
          {vi
            ? `Kết quả: ${score}/${questions.length} câu đúng`
            : `Score: ${score}/${questions.length} correct`}
        </p>
        <ol className="study-quiz-review">
          {questions.map((question, index) => (
            <li key={question.prompt[0]}>
              <h2>
                {index + 1}. {question.prompt[languageIndex]}
              </h2>
              <p
                className={
                  saved[index] === question.correct
                    ? 'study-quiz-correct'
                    : 'study-quiz-incorrect'
                }
              >
                {saved[index] === question.correct
                  ? vi
                    ? 'Đúng'
                    : 'Correct'
                  : vi
                    ? 'Chưa đúng'
                    : 'Incorrect'}
              </p>
              <p>
                {vi ? 'Bạn chọn: ' : 'Your answer: '}
                {question.choices[saved[index]][languageIndex]}
              </p>
              {saved[index] !== question.correct && (
                <p>
                  {vi ? 'Đáp án đúng: ' : 'Correct answer: '}
                  {question.choices[question.correct][languageIndex]}
                </p>
              )}
              <p>{question.explanation[languageIndex]}</p>
            </li>
          ))}
        </ol>
        <div className="study-actions">
          <button
            className="study-primary"
            type="button"
            onClick={() => {
              moveFocus.current = true;
              setDraft([]);
              setRetaking(true);
            }}
          >
            {vi ? 'Làm lại bài test' : 'Retake quiz'}
          </button>
          <Link className="study-text-link" to={overview}>
            {vi ? 'Về tổng quan' : 'Back to overview'}
          </Link>
        </div>
      </>
    );
  }

  return (
    <form
      className="study-quiz-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (quizScore(courseId, draft) === null) return;
        moveFocus.current = true;
        actions.saveQuizAnswers(courseId, draft);
        setRetaking(false);
      }}
    >
      <p>
        {vi
          ? 'Chọn một đáp án cho mỗi câu.'
          : 'Choose one answer for each question.'}
      </p>
      {questions.map((question, index) => (
        <fieldset key={question.prompt[0]}>
          <legend>
            {index + 1}. {question.prompt[languageIndex]}
          </legend>
          {question.choices.map((choice, choiceIndex) => (
            <label className="study-quiz-choice" key={choice[0]}>
              <input
                type="radio"
                ref={index === 0 && choiceIndex === 0 ? firstChoice : undefined}
                name={`question-${index}`}
                required
                checked={draft[index] === choiceIndex}
                onChange={() =>
                  setDraft((answers) => {
                    const next = [...answers];
                    next[index] = choiceIndex;
                    return next;
                  })
                }
              />
              <span>{choice[languageIndex]}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <button className="study-primary" type="submit">
        {vi ? 'Nộp bài test' : 'Submit quiz'}
      </button>
    </form>
  );
}
