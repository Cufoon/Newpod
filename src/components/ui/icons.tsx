import type { FC, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const base = (props: IconProps): IconProps => ({
  width: '1em',
  height: '1em',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  ...props
});

export const SettingsIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='3' />
    <path d='M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' />
  </svg>
);

export const UserIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='8' r='4' />
    <path d='M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1' />
  </svg>
);

export const PlusIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M12 5v14M5 12h14' />
  </svg>
);

export const DeleteIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6' />
  </svg>
);

export const ArrowLeftIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M19 12H5M11 18l-6-6 6-6' />
  </svg>
);

export const CheckIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M4 12.5 9.5 18 20 6.5' />
  </svg>
);

export const LockIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <rect x='4' y='11' width='16' height='10' rx='2' />
    <path d='M8 11V7a4 4 0 0 1 8 0v4' />
  </svg>
);

export const TagIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z' />
    <circle cx='7.5' cy='7.5' r='1' fill='currentColor' stroke='none' />
  </svg>
);

export const RefreshIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M20 11a8 8 0 0 0-14.6-4.6L3 9M3 4v5h5M4 13a8 8 0 0 0 14.6 4.6L21 15M21 20v-5h-5' />
  </svg>
);

export const SpinnerIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='9' strokeOpacity='0.25' />
    <path d='M21 12a9 9 0 0 0-9-9' />
  </svg>
);

export const CloseIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M6 6l12 12M18 6 6 18' />
  </svg>
);

export const ChevronDownIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M6 9l6 6 6-6' />
  </svg>
);

export const EyeIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z' />
    <circle cx='12' cy='12' r='3' />
  </svg>
);

export const EyeOffIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M3 3l18 18M10.6 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.3 4.2M6.5 6.5A17.4 17.4 0 0 0 2 12s3.6 7 10 7c1.5 0 2.9-.4 4.1-.9M9.9 9.9a3 3 0 0 0 4.2 4.2' />
  </svg>
);

export const ClockIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='9' />
    <path d='M12 7v5l3 2' />
  </svg>
);

export const CircleCheckIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='9' />
    <path d='m8.5 12.2 2.4 2.4 4.6-4.8' />
  </svg>
);

export const CirclePauseIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='9' />
    <path d='M10 9v6M14 9v6' />
  </svg>
);

export const CircleXIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='9' />
    <path d='m9 9 6 6M15 9l-6 6' />
  </svg>
);

export const ArrowDownCircleIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='9' />
    <path d='M12 8v8M8.5 12.5 12 16l3.5-3.5' />
  </svg>
);

export const SquareIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <rect x='4' y='4' width='16' height='16' rx='2.5' />
  </svg>
);

export const SquareCheckIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <rect x='4' y='4' width='16' height='16' rx='2.5' />
    <path d='m8 12.2 2.7 2.7L16 9.5' />
  </svg>
);

export const ScaleIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M12 3v18M7 21h10M3 7h18' />
    <path d='m6 7-3 6a3.2 3.2 0 0 0 6 0L6 7z' />
    <path d='m18 7-3 6a3.2 3.2 0 0 0 6 0l-3-6z' />
  </svg>
);

export const TrophyIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18' />
    <path d='M6 3h12v6a6 6 0 0 1-12 0V3z' />
    <path d='M9 21h6M12 15v6' />
  </svg>
);

export const ShieldIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M12 3c2 1.5 4.5 2.4 7 2.4V12c0 4.6-3 7.4-7 9-4-1.6-7-4.4-7-9V5.4C7.5 5.4 10 4.5 12 3z' />
  </svg>
);

export const ShieldHalvedIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M12 3c2 1.5 4.5 2.4 7 2.4V12c0 4.6-3 7.4-7 9-4-1.6-7-4.4-7-9V5.4C7.5 5.4 10 4.5 12 3z' />
    <path d='M12 3v18' />
  </svg>
);

export const PlugIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M9 2v6M15 2v6' />
    <path d='M6 8h12v4a6 6 0 0 1-12 0V8z' />
    <path d='M12 18v4' />
  </svg>
);

export const InboxIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M4 4h16l2 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L4 4z' />
    <path d='M3 14h5l1.5 2.5h5L16 14h5' />
  </svg>
);

export const GlobeIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='9' />
    <path d='M3 12h18' />
    <path d='M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18z' />
  </svg>
);

export const AlertIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='12' cy='12' r='9' />
    <path d='M12 8v5' />
    <circle cx='12' cy='16.5' r='1' fill='currentColor' stroke='none' />
  </svg>
);

export const SearchIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <circle cx='11' cy='11' r='7' />
    <path d='m20 20-3.6-3.6' />
  </svg>
);

export const ChevronRightIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='m9 6 6 6-6 6' />
  </svg>
);

export const GridViewIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <rect x='3' y='3' width='7' height='7' rx='1.5' />
    <rect x='14' y='3' width='7' height='7' rx='1.5' />
    <rect x='3' y='14' width='7' height='7' rx='1.5' />
    <rect x='14' y='14' width='7' height='7' rx='1.5' />
  </svg>
);

export const ListViewIcon: FC<IconProps> = (props) => (
  <svg {...base(props)}>
    <path d='M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' />
  </svg>
);
