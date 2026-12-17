import { Orbit } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Logo() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2 select-none"
      aria-label="OOPS! · Hack@Hustly"
    >
      <Orbit className="size-9 text-sky-300" strokeWidth={1.65} />
      <span className="flex flex-col">
        <span className="text-xl leading-none font-black tracking-tight text-white">
          OOPS!
        </span>
        <span className="mt-1 text-[10px] leading-none font-semibold tracking-[0.13em] text-blue-200">
          HACK@HUSTLY
        </span>
      </span>
    </Link>
  );
}
