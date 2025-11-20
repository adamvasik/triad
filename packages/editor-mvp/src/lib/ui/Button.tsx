import React, { ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
    size?: 'sm' | 'md' | 'lg';
    isLoading?: boolean;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
    children,
    variant = 'primary',
    size = 'md',
    isLoading = false,
    leftIcon,
    rightIcon,
    className = '',
    disabled,
    ...props
}) => {
    const baseClass = 'ui-button';
    const variantClass = `ui-button--${variant}`;
    const sizeClass = `ui-button--${size}`;
    const iconOnlyClass = !children && (leftIcon || rightIcon) ? 'ui-button--icon-only' : '';

    return (
        <button
            className={`${baseClass} ${variantClass} ${sizeClass} ${iconOnlyClass} ${className}`}
            disabled={disabled || isLoading}
            {...props}
        >
            {isLoading && <span className="ui-loading-spinner">...</span>}
            {!isLoading && leftIcon && <span className="ui-button-icon-left">{leftIcon}</span>}
            {children}
            {!isLoading && rightIcon && <span className="ui-button-icon-right">{rightIcon}</span>}
        </button>
    );
};
