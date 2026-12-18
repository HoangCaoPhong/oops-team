import { useState } from 'react';
import { Link } from 'react-router-dom';

export default function Logo() {
  const [failed, setFailed] = useState(false);
  return (
    <Link
      to="/"
      className="flex h-12 -translate-y-[3px] w-[113px] items-center"
      aria-label="hustly.space"
    >
      {failed || import.meta.env.VITE_ROUTER === 'memory' ? (
        <span className="text-lg font-semibold leading-4">
          hustly
          <br />
          <span className="font-normal">space</span>
        </span>
      ) : (
        <img
          src="https://www.hustlyspace.com/_next/static/media/logo.19e74d23.svg"
          className="w-[113px]"
          referrerPolicy="no-referrer"
          alt="hustly space"
          onError={() => setFailed(true)}
        />
      )}
    </Link>
  );
}
