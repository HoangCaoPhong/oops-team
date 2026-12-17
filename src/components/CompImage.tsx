import { useState } from 'react';
import {
  Atom,
  CircuitBoard,
  CodeXml,
  Feather,
  Gem,
  Globe2,
  Layers,
  LineChart,
  Orbit,
  Palette,
  PenTool,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { Competition } from '../types';

// The portable preview never needs a remote image host. These marks also cover missing posters.
const marks: Record<string, [LucideIcon, string, string]> = {
  'hack-at-hustly': [Orbit, '#26204a', '#a5dfff'],
  'dao-canh-trai-dat-2026': [Feather, '#093b41', '#97efe4'],
  'acsl-2026-2027': [CodeXml, '#152e67', '#b6ccff'],
  'animayo-2027-poster': [Palette, '#5b2746', '#ffcae3'],
  'mit-50k-vietnam': [LineChart, '#631d39', '#ffcbce'],
  'hir-writing-2026': [PenTool, '#563927', '#ffdcaf'],
  'earth-prize-2027': [Globe2, '#0b413c', '#94e9c7'],
  'diamond-challenge-2026-2027': [Gem, '#253575', '#b8deff'],
  'if-design-student-award-2027': [Layers, '#672424', '#ffc3ad'],
  'blue-ocean-2027': [Waves, '#0b4164', '#82e2ff'],
  'factorz-tai-xinh-bo-mach': [CircuitBoard, '#2d383a', '#d3f89e'],
};
export default function CompImage({
  item,
  className = '',
}: {
  item: Competition;
  className?: string;
}) {
  const [broken, setBroken] = useState('');
  const [Icon, background, color] = marks[item.id] ?? [
    Atom,
    '#29344c',
    '#b5d9ff',
  ];
  if (
    import.meta.env.VITE_ROUTER !== 'memory' &&
    item.image &&
    item.image !== broken
  )
    return (
      <img
        src={item.image}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(item.image)}
        className={'object-cover ' + className}
      />
    );
  return (
    <div
      aria-hidden="true"
      style={{ backgroundColor: background, color }}
      className={'poster-mark grid place-items-center ' + className}
    >
      <Icon className="size-[52%]" strokeWidth={1.5} />
    </div>
  );
}
