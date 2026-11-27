import React from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2 } from 'lucide-react';

export function BrutalistButton({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variantStyles = {
    primary: 'bg-[#171717] text-white hover:bg-[#252A52]',
    secondary: 'bg-white text-[#171717] hover:bg-[#EEECE5]',
    accent: 'bg-[#B65C3B] text-white hover:bg-[#9c4c2f]',
    danger: 'bg-[#991B1B] text-white hover:bg-[#7F1D1D]',
    ghost: 'bg-transparent text-[#171717] border-transparent shadow-none hover:bg-[#EEECE5]',
  };
  const sizeStyles = {
    sm: 'px-3 py-1.5 text-xs min-h-[36px]',
    md: 'px-5 py-2.5 text-sm min-h-[42px]',
    lg: 'px-7 py-3.5 text-base min-h-[48px]',
  };

  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        variant === 'ghost' ? 'border border-transparent' : 'brutalist-btn'
      } ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function BrutalistPanel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`brutalist-box p-6 ${className}`}>{children}</div>;
}

export function KolamDivider() {
  return (
    <div className="my-6 flex items-center gap-4" aria-hidden="true">
      <div className="h-[2px] flex-1 bg-[#171717]" />
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" className="shrink-0">
        <rect x="14" y="2" width="17" height="17" transform="rotate(45 14 2)" stroke="#171717" strokeWidth="2" />
        <circle cx="14" cy="14" r="3" fill="#B65C3B" />
      </svg>
      <div className="h-[2px] flex-1 bg-[#171717]" />
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-2 border-[#171717] pb-4 mb-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717]">
          {title}
        </h1>
        {subtitle && <p className="text-sm text-[#4A4A45] mt-1 max-w-2xl">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-3 shrink-0">{action}</div>}
    </div>
  );
}

export function StatusNotice({
  tone = 'info',
  title,
  message,
  action,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  const styles = {
    info: 'bg-[#F8F7F2] border-[#252A52] text-[#171717]',
    success: 'bg-[#EEF4EC] border-[#536B4E] text-[#171717]',
    warning: 'bg-[#FDF4EC] border-[#B65C3B] text-[#171717]',
    error: 'bg-[#FEF2F2] border-[#991B1B] text-[#171717]',
  };
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;

  return (
    <div className={`border-2 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${styles[tone]}`}>
      <div className="flex items-start gap-3">
        <Icon className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold">{title}</p>
          <p className="text-xs sm:text-sm text-[#40403C] mt-0.5">{message}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full bg-[#EEECE5] border border-[#171717]/20 animate-pulse"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border-2 border-dashed border-[#171717] bg-[#F8F7F2] p-10 text-center flex flex-col items-center justify-center gap-3">
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect x="18" y="3" width="21" height="21" transform="rotate(45 18 3)" stroke="#171717" strokeWidth="2" />
        <circle cx="18" cy="18" r="3" fill="#252A52" />
      </svg>
      <h3 className="text-lg font-bold text-[#171717]">{title}</h3>
      <p className="text-sm text-[#4A4A45] max-w-md">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-sm font-semibold text-[#171717]">
      <Loader2 className="w-4 h-4 animate-spin" />
      <span>{label}</span>
    </div>
  );
}
