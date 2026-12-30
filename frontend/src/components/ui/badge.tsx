import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-[#EAF4FC] text-[#1457D9]',
        github: 'bg-[#E3E9EF] text-[#10202E]',
        huggingface: 'bg-[#FFF0C2] text-[#6B4A00]',
        secondary: 'bg-slate-100 text-[#526575]',
        outline: 'border border-[#DFE8EF] bg-white text-[#526575]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
