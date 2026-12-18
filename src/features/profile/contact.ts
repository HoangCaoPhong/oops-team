// Accept a handle or a public profile. Do not turn a user-supplied hostname into a trusted contact link.
export function profileUrl(
  field: 'linkedin' | 'github',
  input: string,
): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const host = field === 'linkedin' ? 'linkedin.com' : 'github.com';
  const prefix = field === 'linkedin' ? 'in/' : '';
  const value = raw.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  let handle = value.replace(/^@/, '');
  if (value.includes('/')) {
    if (!value.toLowerCase().startsWith(host + '/' + prefix)) return null;
    handle = value
      .slice(host.length + 1 + prefix.length)
      .split(/[?#]/)[0]
      .replace(/\/$/, '');
    try {
      handle = decodeURIComponent(handle);
    } catch {
      return null;
    }
  } else if (raw !== value) return null;
  const allowed =
    field === 'github'
      ? /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i
      : /^[\p{L}\p{M}\d_-]{1,100}$/u;
  return allowed.test(handle)
    ? 'https://' + host + '/' + prefix + encodeURIComponent(handle)
    : null;
}

export function emailLink(email: string) {
  if (!/^[^\s@?&#%]+@[^\s@?&#%]+\.[^\s@?&#%]+$/.test(email.trim())) return null;
  return 'mailto:' + email.trim();
}
