import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769D2] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 shrink-0 cursor-pointer active:scale-[0.99]',
  {
    variants: {
      variant: {
        default: 'bg-[#082B59] text-white hover:bg-[#0D3A75] shadow-xs',
        royal: 'bg-[#1769D2] text-white hover:bg-[#1254AA] shadow-xs',
        emerald: 'bg-[#16A36A] text-white hover:bg-[#128556] shadow-xs',
        outline:
          'border border-[#E5EAF2] bg-white text-[#172B4D] hover:bg-[#F5F7FB] hover:border-[#CBD5E1]',
        ghost: 'text-[#172B4D] hover:bg-[#F5F7FB] hover:text-[#082B59]',
        destructive: 'bg-[#DC2626] text-white hover:bg-red-700 shadow-xs',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-lg px-3.5 text-xs',
        lg: 'h-11 rounded-xl px-6',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  }
);
Button.displayName = 'Button';
