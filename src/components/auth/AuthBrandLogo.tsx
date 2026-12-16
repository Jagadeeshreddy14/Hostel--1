import React from 'react';

export const HostelBrandCrest: React.FC<{ onDark?: boolean; size?: 'sm' | 'md' | 'lg' }> = ({
  onDark = false,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-14 w-14' : 'h-12 w-12';
  const strokeMain = onDark ? '#FFFFFF' : '#0A2558';
  const fillPerson = onDark ? '#E2E8F0' : '#0A2558';
  const fillAccentPerson = onDark ? '#60A5FA' : '#1D4ED8';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${dim} shrink-0 transition-transform duration-200`}
      aria-hidden="true"
    >
      <path
        d="M10 30L32 12L54 30"
        stroke={strokeMain}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 26V44M47 26V44"
        stroke={strokeMain}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="26.5" cy="30" r="3.4" fill={fillPerson} />
      <path
        d="M21.5 41.5C21.5 37.9 23.8 35.8 26.5 35.8C29.2 35.8 31.5 37.9 31.5 41.5"
        fill={fillPerson}
      />
      <circle cx="37.5" cy="29" r="3.2" fill={fillAccentPerson} />
      <path
        d="M33 41.5C33 38.2 35 36.2 37.5 36.2C40 36.2 42 38.2 42 41.5"
        fill={fillAccentPerson}
      />
      <path d="M13 48C22 42 32 45 32 52C24 52 17 50 13 48Z" fill="#16A34A" />
      <path d="M51 48C42 42 32 45 32 52C40 52 47 50 51 48Z" fill="#22C55E" />
    </svg>
  );
};

export const ForgotLockCrest: React.FC = () => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="h-14 w-14 mx-auto"
    aria-hidden="true"
  >
    <rect x="14" y="27" width="28" height="24" rx="5" fill="#0A2558" />
    <path
      d="M20 27V21C20 15.5 23.8 12 28 12C32.2 12 36 15.5 36 21V27"
      stroke="#0A2558"
      strokeWidth="4"
      strokeLinecap="round"
    />
    <circle cx="28" cy="39" r="3.2" fill="#FFFFFF" />
    <circle cx="44" cy="43" r="10.5" fill="#16A34A" stroke="#FFFFFF" strokeWidth="2.5" />
    <path
      d="M40.5 43C40.5 40.9 42.1 39.2 44.2 39.2C45.6 39.2 46.8 39.9 47.4 41.1M47.5 43C47.5 45.1 45.9 46.8 43.8 46.8C42.4 46.8 41.2 46.1 40.6 44.9"
      stroke="#FFFFFF"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);
