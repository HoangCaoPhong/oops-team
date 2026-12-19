import { useState } from 'react';
import { Link } from 'react-router-dom';

export default function Logo({ textOnly = false }: { textOnly?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <Link
      to="/"
      className="flex h-12 -translate-y-[3px] w-[72px] items-center min-[420px]:w-[113px]"
      aria-label="hustly.space"
    >
      {textOnly || failed || import.meta.env.VITE_ROUTER === 'memory' ? (
        <span className="text-lg font-semibold leading-4">
          hustly
          <br />
          <span className="font-normal">space</span>
        </span>
      ) : (
        <img
          src="https://www.hustlyspace.com/_next/static/media/logo.19e74d23.svg"
          className="hustly-logo w-full"
          referrerPolicy="no-referrer"
          alt="hustly space"
          onError={() => setFailed(true)}
        />
      )}
    </Link>
  );
}
