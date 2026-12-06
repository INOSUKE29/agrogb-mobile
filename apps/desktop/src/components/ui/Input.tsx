import React, { forwardRef } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({
    label,
    error,
    leftIcon,
    rightIcon,
    className = '',
    id,
    ...props
}, ref) => {
    const inputId = id || Math.random().toString(36).substring(7);

    return (
        <div className="w-full flex flex-col gap-1">
            {label && (
                <label htmlFor={inputId} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 tracking-wide">
                    {label}
                </label>
            )}
            <div className="relative flex items-center">
                {leftIcon && (
                    <div className="absolute left-3 text-slate-400 dark:text-[var(--color-muted)] pointer-events-none">
                        {leftIcon}
                    </div>
                )}

                <input
                    ref={ref}
                    id={inputId}
                    className={`
                        w-full h-9 bg-slate-50 dark:bg-[var(--color-background)] text-slate-900 dark:text-white text-sm rounded-lg block px-3 py-1.5 transition-all outline-none border placeholder-slate-400 dark:placeholder-[var(--color-muted)]/60
                        ${error ? 'border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/20' : 'border-slate-200 dark:border-[var(--color-border)] focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20'}
                        ${leftIcon ? 'pl-9' : ''}
                        ${rightIcon ? 'pr-9' : ''}
                        ${className}
                    `}
                    {...props}
                />

                {rightIcon && (
                    <div className="absolute right-3 text-slate-400 dark:text-[var(--color-muted)]">
                        {rightIcon}
                    </div>
                )}
            </div>
            
            {error && (
                <span className="text-xs font-semibold text-red-500 dark:text-red-400 mt-0.5">
                    {error}
                </span>
            )}
        </div>
    );
});

Input.displayName = 'Input';
