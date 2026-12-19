import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, FileText } from 'lucide-react';
import type { Lang } from '../../lib/store';
import { type Level, type Profile, levels, workQuestions } from './model';
import { cvLimit, readCv } from './readCv';

export default function RoadmapProfile({
  profile,
  update,
  start,
  busy,
  canResume,
  lang,
}: {
  profile: Profile;
  update: (patch: Partial<Profile>) => void;
  start: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  canResume: boolean;
  lang: Lang;
}) {
  const vi = lang === 'vi';
  const [upload, setUpload] = useState<{
    status: 'idle' | 'reading' | 'read' | 'error';
    message: string;
  }>({ status: 'idle', message: '' });
  const sequence = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);

  async function chooseFile(file?: File) {
    if (!file) return;
    const attempt = ++sequence.current;
    setUpload({ status: 'reading', message: '' });
    try {
      const text = await readCv(file);
      if (sequence.current !== attempt) return;
      if (!text) throw new Error('empty');
      update({ cv: text });
      setUpload({ status: 'read', message: file.name });
    } catch (error) {
      if (sequence.current !== attempt) return;
      const reason = error instanceof Error ? error.message : '';
      const message =
        reason === 'size'
          ? vi
            ? 'Tệp vượt quá 5 MB.'
            : 'The file exceeds 5 MB.'
          : vi
            ? 'Không đọc được chữ trong tệp. Chọn PDF có lớp văn bản hoặc dán nội dung CV.'
            : 'No text could be read. Choose a text-based PDF or paste your CV.';
      setUpload({ status: 'error', message });
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  return (
    <form className="roadmap-form" onSubmit={start}>
      <fieldset disabled={busy} className="roadmap-panel">
        <legend>{vi ? 'Hồ sơ của bạn' : 'Your profile'}</legend>
        <div className="roadmap-fields">
          <label>
            {vi ? 'Tên' : 'Name'}
            <input
              value={profile.name}
              onChange={(e) => update({ name: e.target.value })}
              autoComplete="off"
              required
              pattern=".*\S.*"
              maxLength={80}
            />
          </label>
          <label>
            {vi ? 'Tuổi' : 'Age'}
            <input
              type="number"
              inputMode="numeric"
              value={profile.age}
              onChange={(e) => update({ age: e.target.value })}
              min={1}
              max={120}
              required
            />
          </label>
          <label>
            {vi ? 'Nghề nghiệp hiện tại' : 'Current occupation'}
            <input
              placeholder={
                vi ? 'Ví dụ Sinh viên CNTT' : 'For example, CS student'
              }
              value={profile.occupation}
              onChange={(e) => update({ occupation: e.target.value })}
              required
              pattern=".*\S.*"
              maxLength={100}
            />
          </label>
          <label>
            <span id="roadmap-level-label">
              {vi ? 'Cấp độ mục tiêu' : 'Target level'}
            </span>
            <select
              aria-labelledby="roadmap-level-label"
              value={profile.level}
              onChange={(e) => update({ level: e.target.value as Level })}
            >
              {levels.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset disabled={busy} className="roadmap-panel">
        <legend>{vi ? 'Phong cách học của bạn' : 'Your learning style'}</legend>
        <p className="roadmap-muted">
          {vi
            ? 'Ba câu hỏi Hustly về cách bạn làm việc với dữ liệu.'
            : 'Three Hustly questions about how you work with data.'}
        </p>
        {workQuestions.map((question, index) => (
          <fieldset className="roadmap-question" key={question.prompt.en}>
            <legend>
              {index + 1}. {question.prompt[lang]}
            </legend>
            {question.choices[lang].map((choice, option) => (
              <label className="roadmap-option" key={choice}>
                <input
                  type="radio"
                  required
                  name={`style-${index}`}
                  checked={profile.work[index] === option}
                  onChange={() => {
                    const work = [...profile.work];
                    work[index] = option;
                    update({ work });
                  }}
                />
                <span>{choice}</span>
              </label>
            ))}
          </fieldset>
        ))}
      </fieldset>

      <fieldset disabled={busy} className="roadmap-panel">
        <legend>{vi ? 'Bổ sung CV' : 'Add your CV'}</legend>
        <label className="roadmap-file">
          <span>
            <FileText size={17} aria-hidden="true" />{' '}
            {vi ? 'Tải CV (không bắt buộc)' : 'Upload CV (optional)'}
          </span>
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            onChange={(e) => void chooseFile(e.currentTarget.files?.[0])}
          />
          <small>
            {vi
              ? 'PDF có lớp văn bản (10 trang đầu) hoặc TXT, tối đa 5 MB.'
              : 'Text-based PDF (first 10 pages) or TXT, up to 5 MB.'}
          </small>
        </label>
        {upload.status !== 'idle' && (
          <p
            role={upload.status === 'error' ? 'alert' : 'status'}
            className="roadmap-muted wrap-anywhere"
          >
            {upload.status === 'reading'
              ? vi
                ? 'Đang đọc CV…'
                : 'Reading CV…'
              : upload.status === 'read'
                ? (vi ? 'Đã đọc ' : 'Read ') + upload.message
                : upload.message}
          </p>
        )}
        <label>
          {vi ? 'Hoặc dán nội dung CV' : 'Or paste your CV'}
          <textarea
            rows={4}
            maxLength={cvLimit}
            value={profile.cv}
            onChange={(e) => {
              sequence.current++;
              setUpload({ status: 'idle', message: '' });
              if (fileInput.current) fileInput.current.value = '';
              update({ cv: e.target.value });
            }}
          />
        </label>
        <p className="roadmap-muted">
          {vi
            ? 'CV, tên và tuổi ở lại trên trình duyệt. Bản trực tuyến gửi nhóm kỹ năng, nhóm nghề và lựa chọn học tập đến máy chủ. Chỉ khi bật AI, máy chủ mới có thể gửi thông tin này cho nhà cung cấp AI.'
            : 'Your CV, name and age stay in your browser. The online version sends skill categories, role group and learning preferences to the server. The server may share these details with an AI provider only when AI is enabled.'}
        </p>
      </fieldset>
      <div className="roadmap-actions">
        <button
          className="roadmap-primary"
          type="submit"
          disabled={busy || upload.status === 'reading'}
        >
          {busy
            ? vi
              ? 'Đang chuẩn bị đề…'
              : 'Preparing questions…'
            : canResume
              ? vi
                ? 'Tiếp tục bài test'
                : 'Continue assessment'
              : vi
                ? 'Bắt đầu bài test'
                : 'Start assessment'}{' '}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
        {busy && (
          <p role="status" className="roadmap-muted">
            {vi
              ? 'Đang chọn câu hỏi theo hồ sơ.'
              : 'Selecting questions for your profile.'}
          </p>
        )}
      </div>
    </form>
  );
}
