import React, { forwardRef } from 'react';
import { Calendar } from 'lucide-react';
import { Input, InputProps } from './Input';

export interface DatePickerProps extends Omit<InputProps, 'type'> {
  mode?: 'date' | 'datetime-local';
}

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  ({ mode = 'date', leftIcon, ...props }, ref) => {
    return (
      <Input
        ref={ref}
        type={mode}
        leftIcon={leftIcon ?? <Calendar className="w-4 h-4 text-slate-400" />}
        {...props}
      />
    );
  }
);

DatePicker.displayName = 'DatePicker';
