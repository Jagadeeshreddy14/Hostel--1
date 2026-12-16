import * as React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-xl border border-[#E5EAF2] bg-white px-3.5 py-2 text-sm text-[#172B4D] placeholder:text-[#8993A4] transition-colors focus-visible:outline-none focus-visible:border-[#1769D2] focus-visible:ring-2 focus-visible:ring-[#1769D2]/20 disabled:cursor-not-allowed disabled:bg-[#F5F7FB] disabled:opacity-60',
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn('text-xs font-semibold leading-none text-[#172B4D]', className)}
    {...props}
  />
));
Label.displayName = 'Label';

export const SelectField = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-xl border border-[#E5EAF2] bg-white px-3.5 py-2 text-sm text-[#172B4D] transition-colors focus-visible:outline-none focus-visible:border-[#1769D2] focus-visible:ring-2 focus-visible:ring-[#1769D2]/20 disabled:cursor-not-allowed disabled:bg-[#F5F7FB] disabled:opacity-60',
      className
    )}
    {...props}
  >
    {children}
  </select>
));
SelectField.displayName = 'SelectField';

export const TextareaField = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[88px] w-full rounded-xl border border-[#E5EAF2] bg-white px-3.5 py-2 text-sm text-[#172B4D] placeholder:text-[#8993A4] transition-colors focus-visible:outline-none focus-visible:border-[#1769D2] focus-visible:ring-2 focus-visible:ring-[#1769D2]/20 disabled:cursor-not-allowed disabled:bg-[#F5F7FB] disabled:opacity-60',
      className
    )}
    {...props}
  />
));
TextareaField.displayName = 'TextareaField';
