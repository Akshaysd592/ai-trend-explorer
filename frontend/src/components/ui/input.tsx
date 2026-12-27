import * as React from 'react';
import { cn } from '@/lib/utils';

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-lg border border-[#DFE8EF] bg-white px-3 py-1.5 text-sm text-[#10202E] placeholder:text-[#526575] focus-visible:outline-none focus-visible:border-[#1457D9] focus-visible:ring-2 focus-visible:ring-[#1457D9]/15 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export { Input };
