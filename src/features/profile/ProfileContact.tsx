import { useState } from 'react';
import { Code2, Eye, Link2, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { actions, type MyProfile } from '../../lib/store';
import { useT } from '../../lib/i18n';
import { emailLink, profileUrl } from './contact';
import type { Person } from '../../data/people';

export function ContactPanel({
  editable,
  contact,
}: {
  editable: boolean;
  contact: Person['contact'];
}) {
  const { lang, t } = useT();
  const vi = lang === 'vi';
  const items = [
    { icon: Mail, label: contact.email, href: emailLink(contact.email) },
    {
      icon: Link2,
      label: contact.linkedin,
      href: profileUrl('linkedin', contact.linkedin ?? ''),
    },
    {
      icon: Code2,
      label: contact.github,
      href: profileUrl('github', contact.github ?? ''),
    },
  ];
  return (
    <section className="card min-w-0 space-y-4 p-5">
      <h2 className="font-semibold">{t('contact')}</h2>
      {editable && (
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-blue-500"
            checked={contact.openToRecruiters}
            onChange={(e) =>
              actions.updateMe({ openToRecruiters: e.target.checked })
            }
          />
          {vi ? 'Cho nhà tuyển dụng xem' : 'Visible to recruiters'}
        </label>
      )}
      {!contact.openToRecruiters ? (
        <p className="text-sm text-white/65">
          {vi ? 'Thông tin liên hệ đang ẩn.' : 'Contact details are hidden.'}
        </p>
      ) : !items.some((i) => i.href) ? (
        <p className="text-sm text-white/65">
          {editable
            ? vi
              ? 'Thêm email, LinkedIn hoặc GitHub trong phần Sửa hồ sơ.'
              : 'Add an email, LinkedIn or GitHub under Edit profile.'
            : vi
              ? 'Chưa có thông tin liên hệ.'
              : 'No contact details provided.'}
        </p>
      ) : (
        <ul>
          {items.map(
            ({ icon: Icon, label, href }) =>
              href && (
                <li key={href}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-11 items-center gap-3 text-brand hover:underline"
                  >
                    <Icon size={17} className="shrink-0" />
                    <span className="min-w-0">{label}</span>
                  </a>
                </li>
              ),
          )}
        </ul>
      )}
      {editable && (
        <>
          <p className="text-sm text-white/65">
            {vi
              ? 'Bản demo chỉ lưu trên trình duyệt này. Chế độ xem thử minh hoạ thông tin được chia sẻ.'
              : 'This demo stores data in this browser only. Preview what a recruiter would see.'}
          </p>
          <Link
            to="/u/me?tab=contact"
            className="btn-ghost inline-flex min-h-11 items-center gap-2 px-4 text-sm"
          >
            <Eye size={16} />
            {vi ? 'Xem như nhà tuyển dụng' : 'Preview as a recruiter'}
          </Link>
        </>
      )}
    </section>
  );
}

const fields = [
  ['name', 'Tên hiển thị', 'Display name'],
  ['headline', 'Giới thiệu ngắn', 'Headline'],
  ['school', 'Trường', 'School'],
  ['location', 'Nơi ở', 'Location'],
  ['skills', 'Kỹ năng (cách nhau bằng dấu phẩy)', 'Skills (comma separated)'],
  ['lookingFor', 'Đang tìm', 'Looking for'],
  ['email', 'Email', 'Email'],
  ['linkedin', 'LinkedIn', 'LinkedIn'],
  ['github', 'GitHub', 'GitHub'],
] as const;
type Field = (typeof fields)[number][0];

export function EditProfile({
  me,
  onDone,
}: {
  me: MyProfile;
  onDone: () => void;
}) {
  const { lang } = useT();
  const vi = lang === 'vi';
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({});
  const [invalid, setInvalid] = useState<Field | null>(null);
  const value = (k: Field) =>
    draft[k] ?? (k === 'skills' ? me.skills.join(', ') : me[k]);
  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const patch: Partial<Pick<MyProfile, Field>> = {};
    for (const [k] of fields) {
      const text = value(k).trim();
      if (
        (k === 'name' && !text) ||
        (k === 'email' && text && !emailLink(text)) ||
        ((k === 'linkedin' || k === 'github') && text && !profileUrl(k, text))
      ) {
        setInvalid(k);
        const field = e.currentTarget.elements.namedItem(k) as HTMLInputElement;
        field.focus();
        return;
      }
      if (draft[k] === undefined) continue;
      if (k === 'skills')
        patch.skills = [
          ...new Set(
            text
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ].slice(0, 12);
      else patch[k] = text;
    }
    actions.updateMe(patch);
    onDone();
  };
  return (
    <form onSubmit={save} className="card grid gap-4 p-5 sm:grid-cols-2">
      {fields.map(([k, vn, en]) => (
        <label key={k} className="min-w-0 space-y-1.5 text-sm">
          <span className="block text-white/75">{vi ? vn : en}</span>
          <input
            type={k === 'email' ? 'email' : 'text'}
            name={k}
            required={k === 'name'}
            value={value(k)}
            placeholder={
              k === 'linkedin'
                ? 'linkedin.com/in/…'
                : k === 'github'
                  ? 'github.com/…'
                  : undefined
            }
            onChange={(e) => {
              setDraft({ ...draft, [k]: e.target.value });
              setInvalid(null);
            }}
            aria-invalid={invalid === k}
            aria-describedby={invalid === k ? 'invalid-field' : undefined}
            maxLength={k === 'name' ? 80 : 160}
            className="input w-full"
          />
        </label>
      ))}
      {invalid && (
        <p
          role="alert"
          id="invalid-field"
          className="text-sm text-rose-300 sm:col-span-2"
        >
          {invalid === 'linkedin' || invalid === 'github'
            ? (vi
                ? 'Nhập tên người dùng hoặc đường dẫn hồ sơ hợp lệ trên '
                : 'Use a username or profile URL on ') +
              (invalid === 'github' ? 'github.com' : 'linkedin.com/in/')
            : vi
              ? 'Kiểm tra tên hiển thị và địa chỉ email.'
              : 'Check the display name and email address.'}
        </p>
      )}
      <p className="text-sm text-white/65 sm:col-span-2">
        {vi
          ? 'Chỉ lưu trong trình duyệt này. Bạn có thể bật hoặc tắt chia sẻ ở mục Liên hệ.'
          : 'Saved in this browser only. Change visibility in Contact.'}
      </p>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-white min-h-11 px-4 py-2">
          {vi ? 'Lưu hồ sơ' : 'Save profile'}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="btn-ghost min-h-11 px-4 py-2"
        >
          {vi ? 'Huỷ' : 'Cancel'}
        </button>
      </div>
    </form>
  );
}
