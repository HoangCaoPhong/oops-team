import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Clock, Plus, Paperclip } from 'lucide-react';
import { byId, competitions } from '../../data';
import { actions, type MyAchievement } from '../../lib/store';
import {
  achievementPoints,
  achievementRank,
  achievementRowKeys,
  creditedResults,
  currentYear,
  hasValidResultYear,
  RESULTS,
  RESULT_VI,
  RESULT_WEIGHT,
  RANK_POINTS,
  contestRank,
  type Achievement,
  type Result,
  type Rank,
} from '../../lib/orank';
import { useT } from '../../lib/i18n';
import ORankNotice from './ORankNotice';
import ORankChip from '../../components/ORankChip';

function ProofInput({ onFile }: { onFile: (name: string) => void }) {
  const { lang } = useT();
  const [error, setError] = useState(false);
  return (
    <div className="min-w-0 space-y-2 text-sm sm:col-span-2">
      <label className="block space-y-2">
        <span className="flex items-center gap-1.5 text-white/80">
          <Paperclip size={15} />
          {lang === 'vi' ? 'Minh chứng' : 'Evidence'}
        </span>
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          className="block w-full min-w-0 file:mr-2 file:cursor-pointer file:rounded-xl file:bg-white/10 file:px-3 file:py-2"
          onChange={(e) => {
            const name = e.target.files?.[0]?.name ?? '';
            const bad = !!name && !/\.(pdf|jpe?g|png)$/i.test(name);
            setError(bad);
            if (bad) e.target.value = '';
            onFile(bad ? '' : name);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-rose-300">
          {lang === 'vi'
            ? 'Chọn PDF, JPG hoặc PNG.'
            : 'Choose a PDF, JPG or PNG.'}
        </p>
      )}
      <p className="text-xs leading-5 text-white/65">
        {lang === 'vi'
          ? 'Demo chỉ lưu tên tệp trên máy. Không tải nội dung lên. Hãy dùng tệp mẫu.'
          : 'Demo stores only a filename locally. File content is never uploaded. Use a sample file.'}
      </p>
    </div>
  );
}

function AddAchievement() {
  const { lang } = useT();
  const vi = lang === 'vi';
  const [open, setOpen] = useState(false);
  const [compId, setCompId] = useState('');
  const [error, setError] = useState('');
  const comp = byId.get(compId);
  function close() {
    setOpen(false);
    setCompId('');
    setError('');
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const title = comp?.title ?? String(data.get('title') ?? '').trim();
    if (!title)
      return setError(
        vi ? 'Nhập tên cuộc thi.' : 'Enter the competition name.',
      );
    const success = actions.addResult({
      competitionId: comp?.id ?? null,
      title,
      tier: comp ? contestRank(comp).rank : (data.get('tier') as Rank),
      result: data.get('result') as Result,
      year: Number(data.get('year')),
    });
    if (!success)
      return setError(
        vi
          ? 'Bạn đã có thành tích cho cuộc thi và năm này.'
          : 'This competition year already has a result.',
      );
    close();
  }

  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="btn-white flex min-h-11 items-center gap-2 px-4 py-2 text-sm"
      >
        <Plus size={16} />
        {vi ? 'Thêm thành tích' : 'Add a result'}
      </button>
    );

  return (
    <form
      onSubmit={submit}
      onChange={() => setError('')}
      className="card grid min-w-0 gap-4 p-4 text-sm sm:grid-cols-2"
    >
      <label className="min-w-0 space-y-1 sm:col-span-2">
        <span className="block text-white/75">
          {vi ? 'Cuộc thi trên Hustly' : 'Competition on Hustly'}
        </span>
        <select
          value={compId}
          onChange={(e) => setCompId(e.target.value)}
          className="input w-full"
        >
          <option value="">
            {vi ? 'Cuộc thi khác (nhập tên)' : 'Other competition'}
          </option>
          {competitions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      {comp ? (
        <p className="text-white/70 sm:col-span-2">
          {vi ? 'Hạng cuộc thi' : 'Competition rank'}{' '}
          <ORankChip {...contestRank(comp)} vi={vi} />
        </p>
      ) : (
        <>
          <label className="min-w-0 space-y-1">
            <span className="block text-white/75">
              {vi ? 'Tên cuộc thi' : 'Competition name'}
            </span>
            <input
              name="title"
              maxLength={160}
              className="input w-full"
              required
            />
          </label>
          <label className="min-w-0 space-y-1">
            <span className="block text-white/75">
              {vi ? 'O-Rank tự khai' : 'Self-reported O-Rank'}
            </span>
            <select name="tier" defaultValue="C" className="input w-full">
              {['A', 'B', 'C'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </>
      )}
      <label className="min-w-0 space-y-1">
        <span className="block text-white/75">{vi ? 'Kết quả' : 'Result'}</span>
        <select
          name="result"
          defaultValue="Participant"
          className="input w-full"
        >
          {RESULTS.map((r) => (
            <option key={r} value={r}>
              {vi ? RESULT_VI[r] : r}
            </option>
          ))}
        </select>
      </label>
      <label className="min-w-0 space-y-1">
        <span className="block text-white/75">{vi ? 'Năm' : 'Year'}</span>
        <input
          name="year"
          type="number"
          min={2015}
          max={currentYear()}
          required
          defaultValue={currentYear()}
          className="input w-full"
        />
      </label>
      <p className="text-sm text-white/70 sm:col-span-2">
        {vi
          ? 'Mỗi cuộc thi được tính một lần mỗi năm. Sau khi lưu, đính kèm minh chứng mẫu để thử bước duyệt.'
          : 'One result per competition per year. After saving, attach sample evidence to try demo approval.'}
      </p>
      {error && (
        <div role="alert" className="text-rose-300 sm:col-span-2">
          <p>{error}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button className="btn-white min-h-11 px-4 py-2">
          {vi ? 'Lưu thành tích' : 'Save result'}
        </button>
        <button
          type="button"
          onClick={close}
          className="btn-ghost min-h-11 px-4 py-2"
        >
          {vi ? 'Huỷ' : 'Cancel'}
        </button>
      </div>
    </form>
  );
}

export default function Achievements({
  list,
  editable,
}: {
  list: Achievement[];
  editable: boolean;
}) {
  const { lang } = useT();
  const vi = lang === 'vi';
  const credited = creditedResults(list);
  const rowKeys = achievementRowKeys(list);
  return (
    <div className="min-w-0 space-y-4">
      {editable && <AddAchievement />}
      {!list.length && (
        <p className="text-white/65">
          {vi ? 'Chưa có thành tích.' : 'No achievements yet.'}
        </p>
      )}
      {list.map((a, index) => {
        const c = a.competitionId ? byId.get(a.competitionId) : null;
        const mine = editable ? (a as MyAchievement) : null;
        const rank = achievementRank(a);
        const validYear = hasValidResultYear(a);
        const year =
          typeof a.year === 'number' && Number.isInteger(a.year)
            ? a.year
            : null;
        const points =
          validYear && credited.includes(a) ? achievementPoints(a) : 0;
        return (
          <article key={rowKeys[index]} className="card min-w-0 space-y-3 p-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">
                  {c ? (
                    <Link to={'/c/' + c.id} className="hover:underline">
                      {a.title}
                    </Link>
                  ) : (
                    a.title
                  )}
                </h2>
                <p className="mt-1.5 text-sm text-white/70">
                  {vi ? RESULT_VI[a.result] : a.result} ·{' '}
                  {year ?? (vi ? 'Chưa rõ năm' : 'Year unknown')} ·{' '}
                  <ORankChip rank={rank} vi={vi} />
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold">+{points}</p>
                {!!points && (
                  <p className="text-xs text-white/60">
                    {RANK_POINTS[rank]} × {RESULT_WEIGHT[a.result]}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
              {a.verified ? (
                <span className="flex items-center gap-1 text-emerald-300">
                  <BadgeCheck size={16} />
                  {vi ? 'Đã duyệt (demo)' : 'Approved (demo)'}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-amber-300">
                  <Clock size={16} />
                  {vi ? 'Chờ xác minh' : 'Pending check'}
                </span>
              )}
              {mine && (
                <button
                  className="min-h-10 px-2 text-white/65 hover:text-rose-300"
                  onClick={() => {
                    if (
                      window.confirm(
                        vi ? 'Xoá thành tích này?' : 'Remove this result?',
                      )
                    )
                      actions.removeResult(mine.id);
                  }}
                >
                  {vi ? 'Xoá' : 'Remove'}
                </button>
              )}
            </div>
            {mine && mine.proofName && (
              <p className="text-sm text-white/70">
                {vi ? 'Tệp mẫu' : 'Sample'} · {mine.proofName}
              </p>
            )}
            {mine &&
              !a.verified &&
              validYear &&
              (!mine.proofName ? (
                <ProofInput
                  onFile={(name) => actions.attachProof(mine.id, name)}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    className="btn-white min-h-11 px-4 text-sm"
                    onClick={() => actions.approveDemo(mine.id)}
                  >
                    {vi ? 'Duyệt thử' : 'Simulate approval'}
                  </button>
                  <button
                    className="btn-ghost min-h-11 px-4 text-sm"
                    onClick={() => actions.attachProof(mine.id, '')}
                  >
                    {vi ? 'Đổi tệp' : 'Change file'}
                  </button>
                </div>
              ))}
          </article>
        );
      })}
      <ORankNotice compact />
    </div>
  );
}
