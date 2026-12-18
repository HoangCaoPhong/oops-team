import { useState } from 'react';
import type { Competition } from '../types';

export default function CompImage({
  item,
  className = '',
}: {
  item: Competition;
  className?: string;
}) {
  const [broken, setBroken] = useState('');
  if (!item.image || item.image === broken)
    return <div aria-hidden="true" className={'bg-[#30333a] ' + className} />;
  return (
    <img
      src={item.image}
      loading="lazy"
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(item.image)}
      className={'bg-[#3e4043] object-cover ' + className}
    />
  );
}
