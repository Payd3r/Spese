import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';

/**
 * Custom SVG icons (24x24 grid, 1.75 stroke, round caps/joins, currentColor), drop-in compatible with lucide components.
 * Rules: 2px optical padding inside the 24 box, corner radius ~2.5-3.5, details on the 1.5px inner grid, one solid dot max.
 */
export type IconComponent = ComponentType<LucideProps>;

function make(name: string, body: React.ReactNode): IconComponent {
  const C: IconComponent = ({ size = 24, strokeWidth = 1.75, absoluteStrokeWidth: _a, children: _c, ...rest }) => (
    <svg
      xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}
    >
      {body}
    </svg>
  );
  C.displayName = name;
  return C;
}

const dot = (cx: number, cy: number, r = 0.9) => <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />;

/** App logo: wallet with euro + clasp (matches the PWA icon). */
export const AppLogo = make('AppLogo', <>
  <path d="M7 6.2v-.7A1.8 1.8 0 0 1 8.8 3.7h6.4A1.8 1.8 0 0 1 17 5.5v.7" />
  <rect x="3.5" y="6.2" width="17" height="13.8" rx="3.6" />
  <path d="M20.5 11.6h-3.9a2 2 0 0 0 0 4h3.9" />
  {dot(16.8, 13.6, 0.8)}
  <path d="M11.9 11.3a2.9 2.9 0 1 0 0 4.1M7 12.5h4.1M7 14.1h4.1" strokeWidth={1.15} />
</>);

/** Wallet (no euro): accounts / tab Patrimonio. */
export const Wallet = make('Wallet', <>
  <path d="M7 6.2v-.7A1.8 1.8 0 0 1 8.8 3.7h6.4A1.8 1.8 0 0 1 17 5.5v.7" />
  <rect x="3.5" y="6.2" width="17" height="13.8" rx="3.6" />
  <path d="M20.5 11.6h-3.9a2 2 0 0 0 0 4h3.9" />
  {dot(16.8, 13.6, 0.8)}
</>);

export const Home = make('Home', <>
  <path d="M4 10.8 12 4l8 6.8v7.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2z" />
  <path d="M9.6 20v-4.4a1 1 0 0 1 1-1h2.8a1 1 0 0 1 1 1V20" />
</>);

export const ShoppingCart = make('ShoppingCart', <>
  <path d="M3 4.2h2.2l1.9 10a1.6 1.6 0 0 0 1.6 1.3h7.9a1.6 1.6 0 0 0 1.6-1.2L20 8.2H5.8" />
  <circle cx="9.3" cy="19.3" r="1.1" /><circle cx="16.7" cy="19.3" r="1.1" />
</>);

export const ShoppingBag = make('ShoppingBag', <>
  <path d="M5.6 8h12.8l.9 10.2a2 2 0 0 1-2 2.1H6.7a2 2 0 0 1-2-2.1z" />
  <path d="M9 8V7a3 3 0 0 1 6 0v1" />
</>);

export const Car = make('Car', <>
  <path d="M5.2 12.4 6.6 8.3a2 2 0 0 1 1.9-1.4h7a2 2 0 0 1 1.9 1.4l1.4 4.1" />
  <path d="M4.4 12.4h15.2A1.4 1.4 0 0 1 21 13.8v3a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 16.8v-3a1.4 1.4 0 0 1 1.4-1.4z" />
  <path d="M6.5 18v1.6M17.5 18v1.6" />
  {dot(7.1, 15.2)}{dot(16.9, 15.2)}
</>);

export const Utensils = make('Utensils', <>
  <path d="M7 3.5v5.7a2.2 2.2 0 0 0 4.4 0V3.5M9.2 3.5V20.5" />
  <path d="M17.5 20.5V3.5c-2.1 1.3-3.2 3.8-3.2 6.5 0 2 1.2 3.2 3.2 3.4" />
</>);

export const Receipt = make('Receipt', <>
  <path d="M5 4.7a1.2 1.2 0 0 1 1.2-1.2h11.6A1.2 1.2 0 0 1 19 4.7v15.8l-2.33-1.6-2.34 1.6L12 18.9l-2.33 1.6-2.34-1.6L5 20.5z" />
  <path d="M9 8.5h6M9 12h6" />
</>);

export const PiggyBank = make('PiggyBank', <>
  <path d="M5.2 12.8c0-3 2.6-5.3 5.8-5.3h2.6c1 0 2 .3 2.8.8l2.2-.7-.7 2.6c.9.8 1.4 1.9 1.4 3.1 0 1.2-.5 2.3-1.3 3.1V18a1 1 0 0 1-1 1h-1.2a1 1 0 0 1-1-1v-.4c-.6.1-1.2.2-1.9.2h-3c-.7 0-1.3-.1-1.9-.2V18a1 1 0 0 1-1 1H8.3a1 1 0 0 1-1-1v-1.7c-1.3-.8-2.1-2-2.1-3.5z" />
  <path d="M10.2 10.6h3.3" />
  {dot(16.6, 11.9, 0.8)}
</>);

export const Plane = make('Plane', <>
  <path d="M21 15.4v-1.9l-7.5-4.6V4.3a1.5 1.5 0 0 0-3 0v4.6L3 13.5v1.9l7.5-2.2V18l-2 1.5v1.3l3.5-1.1 3.5 1.1v-1.3l-2-1.5v-4.8z" />
</>);

export const Banknote = make('Banknote', <>
  <rect x="2.5" y="6" width="19" height="12" rx="3" />
  <circle cx="12" cy="12" r="2.6" />
  {dot(6.3, 12, 0.8)}{dot(17.7, 12, 0.8)}
</>);

/** Two chasing arrows, symmetric around the center. */
export const Sync = make('Sync', <>
  <path d="M19.5 12A7.5 7.5 0 0 0 6.6 6.9" /><path d="M5.2 3.6v3.6h3.6" />
  <path d="M4.5 12a7.5 7.5 0 0 0 12.9 5.1" /><path d="M18.8 20.4v-3.6h-3.6" />
</>);

/* ---- tab bar ---- */
export const TabToday = make('TabToday', <>
  <path d="M4 10.8 12 4l8 6.8v7.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2z" />
  <path d="M9.6 20v-4.4a1 1 0 0 1 1-1h2.8a1 1 0 0 1 1 1V20" />
</>);
export const TabMoves = make('TabMoves', <>
  <path d="M4.5 8h14.5M15.5 4.5 19 8l-3.5 3.5" />
  <path d="M19.5 16H5M8.5 12.5 5 16l3.5 3.5" />
</>);
export const TabWealth = make('TabWealth', <>
  <ellipse cx="12" cy="6.5" rx="7" ry="2.7" />
  <path d="M5 6.5v5.2c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7V6.5" />
  <path d="M5 11.7v5.3c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7v-5.3" />
</>);
export const TabInsights = make('TabInsights', <>
  <path d="M10.5 3.7A8.5 8.5 0 1 0 20.3 13.5H10.5z" />
  <path d="M14 3.6a8.5 8.5 0 0 1 6.4 6.4H14z" />
</>);
export const TabMore = make('TabMore', <>
  <circle cx="5.5" cy="12" r="1.5" fill="currentColor" stroke="none" />
  <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
  <circle cx="18.5" cy="12" r="1.5" fill="currentColor" stroke="none" />
</>);
