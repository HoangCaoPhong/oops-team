import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mail, Trophy } from 'lucide-react';
import Avatar from '../../components/Avatar';
import { useT } from '../../lib/i18n';
import { RESULT_VI } from '../../lib/orank';
import {
  candidates,
  type Candidate,
  company,
  findCandidates,
  roles,
} from './recruitment';

type Position = Candidate['roles'][number];
type SavedInvitation = { position: Position; text: string };

const cities = [...new Set(candidates.map((c) => c.location))];

function Invitation({
  candidate,
  role,
  message,
  onSave,
  onClose,
}: {
  candidate: Candidate;
  role: string;
  message?: string;
  onSave: (text: string) => void;
  onClose: () => void;
}) {
  const { lang } = useT();
  const vi = lang === 'vi';
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(
    message ??
      (vi
        ? `Chào ${candidate.name}, ${company} đang tuyển vị trí ${role}. Bạn có muốn trao đổi thêm về công việc này không?`
        : `Hi ${candidate.name}, ${company} is hiring for the ${role} role. Would you like to discuss this opportunity?`),
  );

  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    const observer = new ResizeObserver(() => {
      modal.querySelector(':focus')?.scrollIntoView({ block: 'nearest' });
    });
    observer.observe(modal);
    return () => observer.disconnect();
  }, []);

  // Native close events are queued and can otherwise dismiss a new invitation.
  function dismiss() {
    dialog.current?.close();
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      aria-labelledby="invite-title"
      aria-describedby="invite-note"
      className="card m-auto w-[min(30rem,calc(100%-2rem))] p-5 text-white backdrop:bg-black/60 sm:p-6"
    >
      <form
        method="dialog"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || message) return;
          onSave(text.trim());
          dismiss();
        }}
      >
        <h2 id="invite-title" className="text-xl font-bold">
          {vi ? 'Lời mời tuyển dụng' : 'Recruitment invitation'}
        </h2>
        <div className="flex items-center gap-3">
          <Avatar name={candidate.name} />
          <div>
            <p className="font-semibold">{candidate.name}</p>
            <p className="text-sm text-white/70">
              {role} · {company}
            </p>
          </div>
        </div>
        <p id="invite-note" className="text-sm leading-relaxed text-white/80">
          {message
            ? vi
              ? 'Đã mô phỏng gửi. Ứng viên không nhận được tin nhắn.'
              : 'Simulated only. No message was delivered.'
            : vi
              ? 'Demo chỉ lưu lời mời trên trang này. Không nhập thông tin cá nhân. Không gửi tin nhắn thật.'
              : 'Demo only. Keep personal details out. Your invitation stays on this page and will not be delivered.'}
        </p>
        <label className="block text-sm font-medium">
          {vi ? 'Lời mời' : 'Message'}
          <textarea
            autoComplete="off"
            rows={5}
            maxLength={500}
            className="input mt-2 w-full resize-y font-normal"
            value={text}
            readOnly={!!message}
            required={!message}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className="btn-ghost min-h-11 px-5"
            onClick={dismiss}
          >
            {vi ? 'Đóng' : 'Close'}
          </button>
          {!message && (
            <button
              disabled={!text.trim()}
              className="btn-white min-h-11 px-5 disabled:opacity-50"
            >
              {vi ? 'Mô phỏng gửi' : 'Simulate sending'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

export default function TalentSearch() {
  const { lang } = useT();
  const vi = lang === 'vi';
  const [role, setRole] = useState('');
  const [city, setCity] = useState('');
  const [query, setQuery] = useState('');
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [active, setActive] = useState<{
    candidate: Candidate;
    position: Position;
  } | null>(null);
  const [invitations, setInvitations] = useState<
    Record<string, SavedInvitation>
  >({});
  const opener = useRef<HTMLButtonElement>(null);

  // Restore visibility after the saved status has shifted the button.
  useLayoutEffect(() => {
    if (active || !opener.current) return;
    opener.current.focus({ preventScroll: true });
    opener.current.scrollIntoView({ block: 'nearest' });
    opener.current = null;
  }, [active]);

  const matches = findCandidates(candidates, role, city, query);
  function clearFilters() {
    setRole('');
    setCity('');
    setQuery('');
    setChoices({});
  }

  return (
    <section aria-label={vi ? 'Ứng viên' : 'Candidates'} className="space-y-4">
      <p className="text-sm leading-relaxed text-white/75">
        {vi
          ? 'Chỉ hiển thị hồ sơ giả lập đã đồng ý nhận lời mời. Vị trí được gợi ý theo kỹ năng. Lời mời không gửi thật và sẽ mất khi rời trang.'
          : 'Only fictional profiles open to recruiters appear here. Skills suggest roles. Invitations are simulated and cleared when you leave this page.'}
      </p>
      <div
        onChange={() => setChoices({})}
        className="grid gap-3 text-sm font-medium sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr]"
      >
        <label>
          {vi ? 'Vị trí tuyển dụng' : 'Hiring role'}
          <select
            className="input mt-2 w-full scroll-mt-24"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="">{vi ? 'Tất cả vị trí' : 'All roles'}</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r[lang]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {vi ? 'Khu vực' : 'Location'}
          <select
            className="input mt-2 w-full scroll-mt-24"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          >
            <option value="">{vi ? 'Tất cả khu vực' : 'All locations'}</option>
            {cities.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="sm:max-lg:col-span-2">
          {vi ? 'Kỹ năng hoặc từ khóa' : 'Skills or keywords'}
          <input
            type="search"
            className="input mt-2 w-full scroll-mt-24"
            placeholder={
              vi ? 'SQL, Figma, tên cuộc thi…' : 'SQL, Figma, competition name…'
            }
            autoComplete="off"
            maxLength={100}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm font-semibold">
          {matches.length}{' '}
          {vi ? 'ứng viên phù hợp' : matches.length === 1 ? 'match' : 'matches'}
        </p>
        <button
          className="min-h-10 text-sm font-medium text-brand hover:underline"
          onClick={clearFilters}
        >
          {vi ? 'Xóa bộ lọc' : 'Clear filters'}
        </button>
      </div>
      {matches.length === 0 ? (
        <p className="card p-8 text-center">
          {vi
            ? 'Không có hồ sơ phù hợp. Thử bỏ bớt điều kiện lọc.'
            : 'No profiles found. Try removing a filter.'}
        </p>
      ) : (
        <ul className="card divide-y divide-line">
          {matches.map((c) => {
            const saved = invitations[c.handle];
            const selected =
              c.roles.length === 1
                ? c.roles[0]
                : c.roles.find(
                    (r) => r.id === (saved?.position.id ?? choices[c.handle]),
                  );
            const position = saved?.position ?? selected;
            return (
              <li
                key={c.handle}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Avatar name={c.name} />
                  <div className="min-w-0 space-y-2">
                    <h2 className="font-semibold">{c.name}</h2>
                    <p className="text-sm text-white/80">
                      {selected?.[lang] ??
                        (c.roles.length
                          ? c.roles.map((r) => r[lang]).join(' / ')
                          : vi
                            ? 'Chưa có vị trí phù hợp'
                            : 'No matching role')}{' '}
                      · {c.location}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {c.skills.map((skill) => (
                        <span className="chip" key={skill}>
                          {skill}
                        </span>
                      ))}
                    </div>
                    {c.results.length > 0 && (
                      <details className="text-sm">
                        <summary className="w-fit scroll-mt-24 py-1 text-brand hover:underline">
                          {c.results.length}{' '}
                          {vi
                            ? 'thành tích đã duyệt'
                            : c.results.length === 1
                              ? 'approved result'
                              : 'approved results'}
                          <span className="sr-only"> · {c.name}</span>
                        </summary>
                        {c.results.map((a, i) => (
                          <p
                            key={i}
                            className="mt-2 flex items-start gap-2 text-white/80"
                          >
                            <Trophy
                              size={15}
                              className="mt-0.5 shrink-0 text-amber-300"
                              aria-hidden
                            />
                            {vi ? RESULT_VI[a.result] : a.result} · {a.title} (
                            {a.year})
                          </p>
                        ))}
                      </details>
                    )}
                  </div>
                </div>
                <div className="space-y-2 text-center sm:max-w-60">
                  {!saved && c.roles.length > 1 && (
                    <select
                      className="input block w-full scroll-mt-24"
                      aria-label={
                        vi ? `Vị trí mời ${c.name}` : `Role for ${c.name}`
                      }
                      value={selected?.id ?? ''}
                      onChange={(e) =>
                        setChoices({ ...choices, [c.handle]: e.target.value })
                      }
                    >
                      <option value="" disabled>
                        {vi
                          ? 'Chọn vị trí để liên hệ'
                          : 'Select a role to contact'}
                      </option>
                      {c.roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r[lang]}
                        </option>
                      ))}
                    </select>
                  )}
                  {saved && (
                    <p role="status" className="text-sm text-emerald-300">
                      {vi ? 'Đã mô phỏng gửi' : 'Sending simulated'}
                      <span className="block text-white/75">
                        {saved.position[lang]}
                      </span>
                    </p>
                  )}
                  <button
                    className="btn-ghost inline-flex min-h-11 w-full scroll-mt-24 items-center justify-center gap-2 px-5 text-brand disabled:opacity-60"
                    aria-haspopup="dialog"
                    disabled={!position}
                    onClick={(event) => {
                      if (!position) return;
                      opener.current = event.currentTarget;
                      setActive({ candidate: c, position });
                    }}
                  >
                    <Mail size={16} aria-hidden />
                    {saved
                      ? vi
                        ? 'Xem lời mời'
                        : 'View invitation'
                      : vi
                        ? 'Liên hệ'
                        : 'Contact'}
                    <span className="sr-only"> {c.name}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {active && (
        <Invitation
          candidate={active.candidate}
          role={active.position[lang]}
          message={invitations[active.candidate.handle]?.text}
          onSave={(text) =>
            setInvitations({
              ...invitations,
              [active.candidate.handle]: { text, position: active.position },
            })
          }
          onClose={() => setActive(null)}
        />
      )}
    </section>
  );
}
