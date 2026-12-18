/**
 * Participation proof check. Runs in the browser: the file is read locally and never uploaded.
 * Text proofs (.eml, .txt) can be approved automatically. Images and PDFs need OCR or a
 * moderator, so they go to the review queue unless a hard check fails.
 */
import type { Competition } from '../../types';
import { normalize } from '../../lib/search';

export type ProofKind = 'certificate' | 'organizer-email';
export type CheckState = 'pass' | 'fail' | 'manual';
export type Check = { id: string; state: CheckState; vi: string; en: string };
export type Verdict = 'approved' | 'pending' | 'rejected';

const TEXT = ['eml', 'txt'];
const ALLOWED = [...TEXT, 'pdf', 'png', 'jpg', 'jpeg', 'webp'];
const MAX_BYTES = 10 * 1024 * 1024;
const HASHES = 'hustly-proof-hashes';

export function organizerDomains(c: Competition): string[] {
  const domains = new Set<string>();
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(c.organizer.trim()))
    domains.add(c.organizer.trim().toLowerCase());
  try {
    if (c.sourceUrl)
      domains.add(new URL(c.sourceUrl).hostname.replace(/^www\./, ''));
  } catch {
    /* ignore malformed source links */
  }
  return [...domains];
}

const matchesDomain = (host: string, domains: string[]) =>
  domains.some((d) => host === d || host.endsWith('.' + d));

function header(raw: string, name: string) {
  const match = raw.match(new RegExp('^' + name + ':\\s*(.+)$', 'im'));
  return match ? match[1].trim() : '';
}

async function sha256(file: File) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    await file.arrayBuffer(),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readHashes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(HASHES) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

export function rememberHash(hash: string, owner: string) {
  try {
    localStorage.setItem(
      HASHES,
      JSON.stringify({ ...readHashes(), [hash]: owner }),
    );
  } catch {
    /* storage full or blocked: the duplicate check simply forgets */
  }
}

export async function verifyProof(
  file: File,
  kind: ProofKind,
  c: Competition,
  entrant: string,
  owner: string,
): Promise<{ checks: Check[]; verdict: Verdict; hash: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const checks: Check[] = [];
  const add = (id: string, state: CheckState, vi: string, en: string) =>
    checks.push({ id, state, vi, en });

  const okFormat = ALLOWED.includes(ext) && file.size <= MAX_BYTES;
  add(
    'format',
    okFormat ? 'pass' : 'fail',
    okFormat
      ? 'Định dạng và dung lượng hợp lệ'
      : 'Chỉ nhận PDF, ảnh, .eml hoặc .txt dưới 10 MB',
    okFormat
      ? 'Valid format and size'
      : 'Only PDF, image, .eml or .txt files under 10 MB',
  );
  if (!okFormat) return { checks, verdict: 'rejected', hash: '' };

  const hash = await sha256(file);
  const seenBy = readHashes()[hash];
  const duplicate = seenBy && seenBy !== owner;
  add(
    'duplicate',
    duplicate ? 'fail' : 'pass',
    duplicate
      ? 'Tệp này đã được dùng cho một đánh giá khác'
      : 'Tệp chưa từng được dùng làm minh chứng',
    duplicate
      ? 'This file already backs another review'
      : 'File has not been used as proof before',
  );

  const readable = TEXT.includes(ext);
  const text = readable ? await file.text() : '';
  const body = normalize(text);
  const title = normalize(c.title);
  const name = normalize(entrant);

  if (kind === 'organizer-email') {
    if (ext !== 'eml' && ext !== 'txt') {
      add(
        'sender',
        'manual',
        'Ảnh chụp email cần kiểm duyệt viên đối chiếu người gửi',
        'A screenshot of an email needs a moderator to check the sender',
      );
    } else {
      const from = header(text, 'From').toLowerCase();
      // The address is the last @ in the header: display names may contain one too.
      const host = [...from.matchAll(/@([a-z0-9.-]+)/g)].pop()?.[1] ?? '';
      const domains = organizerDomains(c);
      const senderOk = !!host && matchesDomain(host, domains);
      add(
        'sender',
        senderOk ? 'pass' : domains.length ? 'fail' : 'manual',
        senderOk
          ? `Người gửi thuộc tên miền BTC (${host})`
          : domains.length
            ? `Người gửi ${host || 'không rõ'} không thuộc ${domains.join(', ')}`
            : 'Chưa biết tên miền BTC, chuyển kiểm duyệt',
        senderOk
          ? `Sender belongs to the organizer domain (${host})`
          : domains.length
            ? `Sender ${host || 'unknown'} is not on ${domains.join(', ')}`
            : 'Organizer domain unknown, sent to a moderator',
      );
      const dkim = header(text, 'DKIM-Signature').match(/\bd=([^;\s]+)/i)?.[1];
      const signed = !!dkim && matchesDomain(dkim.toLowerCase(), domains);
      add(
        'dkim',
        signed ? 'pass' : 'manual',
        signed
          ? 'Chữ ký DKIM khớp tên miền BTC'
          : 'Không thấy chữ ký DKIM của BTC, cần đối chiếu thêm',
        signed
          ? 'DKIM signature matches the organizer domain'
          : 'No organizer DKIM signature, needs a closer look',
      );
      const sent = Date.parse(header(text, 'Date'));
      const opens = Date.parse(c.startDate) - 60 * 864e5;
      const closes = Date.parse(c.endDate) + 365 * 864e5;
      const inWindow = sent >= opens && sent <= closes;
      add(
        'date',
        Number.isNaN(sent) ? 'manual' : inWindow ? 'pass' : 'fail',
        Number.isNaN(sent)
          ? 'Không đọc được ngày gửi'
          : inWindow
            ? 'Ngày gửi nằm trong thời gian diễn ra cuộc thi'
            : 'Ngày gửi không khớp thời gian cuộc thi',
        Number.isNaN(sent)
          ? 'Send date unreadable'
          : inWindow
            ? 'Sent during the competition window'
            : 'Send date is outside the competition window',
      );
    }
  }

  if (readable) {
    const mentions = !!title && body.includes(title);
    add(
      'contest',
      mentions ? 'pass' : 'fail',
      mentions
        ? 'Nội dung nhắc đúng tên cuộc thi'
        : 'Nội dung không nhắc tên cuộc thi',
      mentions
        ? 'Content names this competition'
        : 'Content does not name this competition',
    );
    const named = !!name && body.includes(name);
    add(
      'name',
      named ? 'pass' : 'manual',
      named
        ? 'Tên người tham gia khớp hồ sơ'
        : 'Không thấy tên trong hồ sơ, cần đối chiếu',
      named
        ? 'Entrant name matches the profile'
        : 'Profile name not found, needs matching',
    );
  } else {
    add(
      'ocr',
      'manual',
      'Ảnh hoặc PDF cần đọc chữ (OCR) để khớp tên cuộc thi và tên bạn',
      'Images and PDFs need OCR to match the competition and your name',
    );
  }

  const verdict: Verdict = checks.some((x) => x.state === 'fail')
    ? 'rejected'
    : checks.every((x) => x.state === 'pass')
      ? 'approved'
      : 'pending';
  return { checks, verdict, hash };
}
