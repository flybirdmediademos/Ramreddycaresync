import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'navy' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary: 'bg-[#7C3AED] text-white hover:bg-[#6D28D9] shadow-sm shadow-[#7C3AED]/20',
    navy: 'bg-[#2E2A4A] text-white hover:bg-[#23203B] shadow-sm shadow-[#2E2A4A]/20',
    secondary: 'bg-[#EDE5FF] text-[#6D28D9] hover:bg-[#E2D4FE]',
    outline: 'bg-white border border-[#E2D9F3] text-[#1F1738] hover:bg-[#F7F3FC]',
    ghost: 'bg-transparent text-[#6B6085] hover:bg-[#EFE9FA] hover:text-[#1F1738]',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C]',
    gold: 'bg-[#F6CF92] text-[#1F1738] hover:bg-[#F3C277] font-semibold',
  };
  const sizes = {
    sm: 'h-9 px-3.5 text-xs rounded-xl',
    md: 'h-11 px-5 text-sm rounded-2xl',
    lg: 'h-12 px-6 text-base rounded-2xl',
  };
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = 'blue',
  className,
}: {
  children: React.ReactNode;
  tone?: 'blue' | 'green' | 'lavender' | 'peach' | 'amber' | 'red' | 'slate' | 'navy';
  className?: string;
}) {
  const tones = {
    blue: 'bg-[#EEF0FF] text-[#5B21B6] border border-[#DDD6FE]',
    green: 'bg-[#ECFDF5] text-[#16A34A] border border-[#BBF7D0]',
    lavender: 'bg-[#F3E8FF] text-[#6D28D9] border border-[#E9D5FF]',
    peach: 'bg-[#FFF1E6] text-[#C2410C] border border-[#FED7AA]',
    amber: 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]',
    red: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
    slate: 'bg-[#EFE9FA] text-[#53486E] border border-[#E2D9F3]',
    navy: 'bg-[#2E2A4A] text-white border border-[#2E2A4A]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-2xl bg-[#E2D9F3]/70', className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="cs-card flex flex-col items-center justify-center p-8 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDE5FF] text-[#7C3AED]">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[#1F1738]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#6B6085]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1F1738]/45 backdrop-blur-[2px] p-0 sm:p-4">
      <div
        className={cn(
          'w-full bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2D9F3] shadow-2xl max-h-[90vh] flex flex-col cs-animate-in',
          maxWidth
        )}
      >
        <div className="flex items-center justify-between border-b border-[#E2D9F3] px-5 py-4">
          <h3 className="text-base font-bold text-[#1F1738]">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFE9FA] text-[#6B6085] hover:text-[#1F1738] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

const ToastContext = createContext<{
  toast: (message: string, type?: ToastItem['type']) => void;
}>({ toast: () => undefined });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'pointer-events-auto flex items-start gap-2.5 rounded-2xl border px-4 py-3 shadow-lg bg-white text-sm font-medium cs-animate-in',
              item.type === 'success' && 'border-[#BBF7D0] text-[#14532D]',
              item.type === 'error' && 'border-[#FECACA] text-[#7F1D1D]',
              item.type === 'info' && 'border-[#DDD6FE] text-[#5B21B6]'
            )}
          >
            {item.type === 'success' && <CheckCircle2 className="h-5 w-5 text-[#16A34A] shrink-0 mt-0.5" />}
            {item.type === 'error' && <AlertCircle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />}
            {item.type === 'info' && <Info className="h-5 w-5 text-[#7C3AED] shrink-0 mt-0.5" />}
            <span className="flex-1">{item.message}</span>
            <button
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
              className="text-[#958AAD] hover:text-[#1F1738] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
