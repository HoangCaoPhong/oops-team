import { useEffect, useRef, useState, type FormEvent } from 'react';
import { today } from '../../../server/deadlines.mjs';

type Side = 'organizer' | 'enterprise';
type Meeting = {
  id: string;
  version: number;
  event: string;
  skills: string;
  role: 'mentor' | 'judge' | 'expert';
  partner: string;
  deadline: string;
  status: 'open' | 'proposed' | 'confirmed' | 'declined' | 'expired';
  expert?: string;
  slot?: string;
  organizerConfirmed: boolean;
  enterpriseConfirmed: boolean;
};
type Inbox = {
  organizationId: string;
  subjectId: string;
  validUntil: number;
  side: Side;
  partners: { id: string; name: string }[];
  requests: Meeting[];
};

const primary = 'btn-white min-h-11 px-5 disabled:opacity-60';
const secondary = 'btn-ghost min-h-11 px-5';
const input = 'input mt-1 block w-full';
const roles = {
  mentor: ['Cố vấn', 'Mentor'],
  judge: ['Giám khảo', 'Judge'],
  expert: ['Chuyên gia', 'Expert'],
};
const states = {
  open: ['Chờ doanh nghiệp đề xuất', 'Awaiting a proposal'],
  proposed: ['Đang thống nhất giờ', 'Awaiting agreement'],
  confirmed: ['Đã chốt lịch', 'Time confirmed'],
  declined: ['Đã từ chối', 'Declined'],
  expired: ['Đã quá hạn', 'Expired'],
};
const errors: Record<number, string[]> = {
  400: [
    'Kiểm tra nội dung và chọn giờ trong tương lai, không sau hạn tổ chức.',
    'Check the fields and choose a future time on or before the deadline.',
  ],
  401: [
    'Cần đăng nhập lại. Nếu vừa gửi thay đổi, hãy kiểm tra danh sách trước khi thử lại.',
    'Sign in again. If you just submitted a change, check the list before retrying.',
  ],
  403: [
    'Tổ chức chưa được xác thực hoặc chưa được cấp quyền.',
    'Organization verification and access are required.',
  ],
  409: [
    'Dữ liệu đã đổi hoặc giờ hẹn không còn hợp lệ. Tải lại trước khi thao tác tiếp.',
    'The request changed or the time is invalid. Reload before continuing.',
  ],
  503: [
    'Điều phối chưa khả dụng. Không thể mở dữ liệu tổ chức.',
    'Scheduling is currently unavailable. Organization data could not be opened.',
  ],
  0: [
    'Chưa xác định được kết quả. Tải lại danh sách để kiểm tra trước khi thử lại.',
    'The outcome is unknown. Reload the list before trying again.',
  ],
};

async function post(body: object) {
  const response = await fetch('/api/expert-requests', {
    method: 'POST',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw response.status;
  return response.json();
}

export default function Coordination({ vi }: { vi: boolean }) {
  const [inbox, setInbox] = useState<Inbox>();
  const [enterpriseId, setEnterpriseId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<number>();
  const [saved, setSaved] = useState(false);
  const epoch = useRef(0);
  useEffect(() => {
    if (!inbox) return;
    function expire() {
      epoch.current++;
      setInbox(undefined);
      setEnterpriseId('');
      setError(401);
      setSaved(false);
      setBusy(false);
    }
    const until = inbox.validUntil;
    const check = () => {
      if (Date.now() >= until) expire();
    };
    const timer = window.setTimeout(
      expire,
      Math.min(until - Date.now(), 2_147_483_647),
    );
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pagehide', expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pagehide', expire);
    };
  }, [inbox]);
  useEffect(
    () => () => {
      epoch.current++;
    },
    [],
  );
  const creating = useRef<HTMLFormElement>(null);
  const language = vi ? 0 : 1;
  const organizer = inbox?.side === 'organizer';
  async function load(change?: {
    action: string;
    id?: string;
    version?: number;
  }) {
    if (busy) return;
    const current = epoch.current;
    setBusy(true);
    setError(undefined);
    setSaved(false);
    try {
      if (change?.action === 'create') {
        const draft = {
          ...change,
          expectedOrganizer: inbox?.organizationId,
          expectedSubject: inbox?.subjectId,
          submissionId: crypto.randomUUID(),
        };
        try {
          await post(draft);
        } catch (failure) {
          // A lost response may follow a successful commit. Reuse the exact submission once.
          if (
            !(failure instanceof TypeError) ||
            current !== epoch.current ||
            !inbox ||
            Date.now() >= inbox.validUntil
          )
            throw failure;
          await post(draft);
        }
      } else if (change) {
        await post({
          ...change,
          expectedOrganization: inbox?.organizationId,
          expectedSubject: inbox?.subjectId,
        });
      }
      // Re-check access and render the server's current snapshot after each write.
      if (current !== epoch.current) return;
      const started = Date.now();
      const data = await post({ action: 'list' });
      if (current !== epoch.current) return;
      if (
        !['organizer', 'enterprise'].includes(data?.side) ||
        typeof data.organizationId !== 'string' ||
        typeof data.subjectId !== 'string' ||
        !Number.isSafeInteger(data.validForMs) ||
        !Array.isArray(data.requests) ||
        !Array.isArray(data.partners)
      )
        throw new Error();
      const validUntil = started + data.validForMs;
      if (Date.now() >= validUntil) throw 401;
      const same =
        data.organizationId === inbox?.organizationId &&
        data.subjectId === inbox?.subjectId;
      setInbox({ ...data, validUntil });
      if (change?.action === 'create' || !same) {
        creating.current?.reset();
        setEnterpriseId('');
      } else if (
        !data.partners.some((p: { id: string }) => p.id === enterpriseId)
      ) {
        // A removed option must never select the next company for this draft.
        setEnterpriseId('');
      }
      setSaved(!!change && same);
    } catch (e) {
      if (current !== epoch.current) return;
      const status = typeof e === 'number' ? e : 0;
      if (status !== 400) {
        setInbox(undefined);
        setEnterpriseId('');
      }
      setError(change && status >= 500 ? 0 : status);
    } finally {
      if (current === epoch.current) setBusy(false);
    }
  }
  function submit(
    e: FormEvent<HTMLFormElement>,
    action: string,
    item?: Meeting,
  ) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    void load({
      action,
      ...fields,
      ...(item && { id: item.id, version: item.version }),
    });
  }
  return (
    <div className="space-y-4">
      <button
        type="button"
        className={secondary}
        disabled={busy}
        onClick={() => void load()}
      >
        {inbox || error !== undefined
          ? vi
            ? 'Tải lại'
            : 'Reload'
          : vi
            ? 'Kiểm tra quyền điều phối'
            : 'Check scheduling access'}
      </button>
      <p role="status" className="text-sm text-brand">
        {busy
          ? vi
            ? 'Đang kiểm tra…'
            : 'Checking…'
          : saved && (vi ? 'Đã lưu thay đổi.' : 'Changes saved.')}
      </p>
      {error !== undefined && (
        <p role="alert" className="text-amber-200">
          {(errors[error] ?? errors[0])[language]}
        </p>
      )}
      {inbox && (
        <fieldset
          key={JSON.stringify([inbox.organizationId, inbox.subjectId])}
          disabled={busy}
          className="min-w-0 space-y-5 disabled:opacity-70"
        >
          <legend className="mb-3 font-semibold">
            {organizer
              ? vi
                ? 'Ban tổ chức'
                : 'Organizer'
              : vi
                ? 'Doanh nghiệp'
                : 'Enterprise'}{' '}
            · {vi ? 'Giờ Hà Nội (UTC+7)' : 'Hanoi time (UTC+7)'}
          </legend>
          {organizer &&
            (inbox.partners.length ? (
              <form
                ref={creating}
                className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-6"
                onSubmit={(e) => submit(e, 'create')}
              >
                <label>
                  {vi ? 'Doanh nghiệp đối tác' : 'Partner company'}
                  <select
                    name="enterpriseId"
                    className={input}
                    required
                    value={enterpriseId}
                    onChange={(event) => setEnterpriseId(event.target.value)}
                  >
                    <option value="" disabled>
                      {vi ? 'Chọn đối tác' : 'Select partner'}
                    </option>
                    {inbox.partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {vi ? 'Cuộc thi' : 'Competition'}
                  <input
                    className={input}
                    name="event"
                    required
                    maxLength={120}
                  />
                </label>
                <label>
                  {vi ? 'Vai trò' : 'Role'}
                  <select name="role" className={input}>
                    {Object.entries(roles).map(([key, labels]) => (
                      <option key={key} value={key}>
                        {labels[language]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {vi ? 'Hạn tổ chức' : 'Deadline'}
                  <input
                    className={input}
                    type="date"
                    name="deadline"
                    min={today()}
                    required
                  />
                </label>
                <label className="sm:col-span-2">
                  {vi ? 'Kỹ năng cần luyện' : 'Skills to practice'}
                  <input
                    className={input}
                    name="skills"
                    required
                    maxLength={240}
                  />
                </label>
                <button className={primary + ' justify-self-start'}>
                  {vi ? 'Tạo yêu cầu' : 'Create request'}
                </button>
              </form>
            ) : (
              <p>
                {vi
                  ? 'Chưa có doanh nghiệp đối tác được duyệt.'
                  : 'No approved partner companies yet.'}
              </p>
            ))}
          {!inbox.requests.length && (
            <p className="text-muted">
              {vi ? 'Chưa có yêu cầu.' : 'No requests yet.'}
            </p>
          )}
          {inbox.requests.length === 100 && (
            <p>
              {vi
                ? 'Hiển thị 100 yêu cầu mới nhất.'
                : 'Showing 100 most recent requests.'}
            </p>
          )}
          {inbox.requests.map((item) => {
            const { id, version } = item;
            const editable =
              item.status === 'open' || item.status === 'proposed';
            const confirmed = organizer
              ? item.organizerConfirmed
              : item.enterpriseConfirmed;
            const partner =
              inbox.partners.find((p) => p.id === item.partner)?.name ??
              item.partner;
            return (
              <article
                key={id}
                className="card space-y-3 p-4 wrap-anywhere sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xl font-semibold">{item.event}</h3>
                  <span className="font-medium text-brand">
                    {states[item.status][language]}
                  </span>
                </div>
                <p>
                  {roles[item.role][language]} · {item.skills}
                </p>
                <p className="text-sm text-white/75">
                  {partner} · {vi ? 'Hạn' : 'Due'} {item.deadline}
                </p>
                {item.slot && (
                  <div className="rounded-xl bg-panel-2 p-3">
                    <p className="font-semibold">
                      {item.expert} · {item.slot.replace('T', ' ')} (UTC+7)
                    </p>
                    {item.status === 'proposed' && (
                      <p className="text-sm text-white/75">
                        {confirmed
                          ? vi
                            ? 'Bạn đã xác nhận. Đang chờ đối tác.'
                            : 'You confirmed. Waiting for partner.'
                          : item.enterpriseConfirmed || item.organizerConfirmed
                            ? vi
                              ? 'Đối tác đã xác nhận.'
                              : 'Partner confirmed.'
                            : vi
                              ? 'Chưa bên nào xác nhận.'
                              : 'Neither party has confirmed.'}
                      </p>
                    )}
                  </div>
                )}
                {editable && (
                  <>
                    {(!organizer || item.slot) && (
                      <form
                        key={version}
                        className="grid gap-3 sm:grid-cols-2"
                        onSubmit={(e) => submit(e, 'propose', item)}
                      >
                        {!organizer && (
                          <label>
                            {vi
                              ? 'Tên hiển thị của chuyên gia'
                              : 'Expert display name'}
                            <input
                              className={input}
                              name="expert"
                              maxLength={80}
                              defaultValue={item.expert}
                              required
                            />
                          </label>
                        )}
                        <label>
                          {vi ? 'Giờ đề xuất (UTC+7)' : 'Proposed time (UTC+7)'}
                          <input
                            type="datetime-local"
                            className={input}
                            name="slot"
                            required
                            max={item.deadline + 'T23:59'}
                          />
                        </label>
                        {item.slot && (
                          <p className="text-sm text-muted sm:col-span-2">
                            {vi
                              ? 'Đề xuất mới sẽ xóa cả hai xác nhận cũ.'
                              : 'A new proposal clears both confirmations.'}
                          </p>
                        )}
                        <div className="sm:col-span-2">
                          <button className={secondary}>
                            {vi ? 'Đề xuất giờ' : 'Propose time'}
                          </button>
                        </div>
                      </form>
                    )}
                    <div className="flex flex-wrap gap-3 border-t border-line pt-3">
                      {item.slot && !confirmed && (
                        <button
                          className={primary}
                          onClick={() =>
                            void load({ action: 'confirm', id, version })
                          }
                        >
                          {vi ? 'Xác nhận giờ' : 'Confirm time'}
                        </button>
                      )}
                      <button
                        className={secondary}
                        onClick={() => {
                          if (
                            window.confirm(
                              vi
                                ? 'Từ chối và đóng yêu cầu này?'
                                : 'Decline and close this request?',
                            )
                          )
                            void load({ action: 'decline', id, version });
                        }}
                      >
                        {vi ? 'Từ chối' : 'Decline'}
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}
