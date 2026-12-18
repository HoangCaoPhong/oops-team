// RFC 9110 §5.6.7: normalize obsolete HTTP dates to IMF-fixdate before
// checking the weekday and calendar date. All three formats are UTC.
function httpDate(value, reference) {
  if (!value) return;
  const asctime = /^(\w{3}) (\w{3}) ( \d|\d{2}) (\d\d:\d\d:\d\d) (\d{4})$/.exec(
    value,
  );
  const rfc850 =
    /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d\d)-(\w{3})-(\d\d) (\d\d:\d\d:\d\d) GMT$/.exec(
      value,
    );
  if (asctime) {
    const [, day, month, date, time, year] = asctime;
    value = `${day}, ${date.replace(' ', '0')} ${month} ${year} ${time} GMT`;
  } else if (rfc850) {
    const [, day, date, month, shortYear, time] = rfc850;
    // Choose the most recent matching year no more than 50 years ahead.
    const limit = new Date(reference);
    const lastYear = limit.getUTCFullYear() + 50;
    limit.setUTCFullYear(lastYear);
    const year = lastYear - ((lastYear - Number(shortYear)) % 100);
    const format = (y) =>
      `${day.slice(0, 3)}, ${date} ${month} ${y} ${time} GMT`;
    value =
      Date.parse(format(year)) > limit.getTime()
        ? format(year - 100)
        : format(year);
  }
  // RFC 9110 §5.6.7 and RFC 5322 §3.3. JS also round-trips five-digit years.
  const parsed = new Date(value);
  const year = parsed.getUTCFullYear();
  if (year >= 1900 && year <= 9999 && parsed.toUTCString() === value)
    return parsed.getTime();
}

export function retryDelayMs(headers) {
  const hint = headers?.get?.('retry-after')?.trim();
  if (!hint) return;
  if (/^\d+$/.test(hint)) {
    const delay = Number(hint) * 1000;
    if (Number.isSafeInteger(delay)) return delay;
    return;
  }
  const now = Date.now();
  const sent = httpDate(headers.get('date'), now) ?? now;
  const until = httpDate(hint, sent);
  if (until !== undefined) return Math.max(0, until - sent);
}
