import React, { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
    label,
    error,
    leftIcon,
    rightIcon,
    className = '',
    id,
    ...props
}) => {
    const inputId = id || `input-${Math.random().toString(36).substr(2, 9)}`;

    return (
        <div className={`ui-input-wrapper ${className}`}>
            {label && (
                <label htmlFor={inputId} className="ui-input-label">
                    {label}
                </label>
            )}
            <div className="ui-input-container">
                {leftIcon && (
                    <div className="ui-input-icon ui-input-icon--left">
                        {leftIcon}
                    </div>
                )}
                <input
                    id={inputId}
                    className={`ui-input ${error ? 'ui-input--error' : ''} ${leftIcon ? 'ui-input--has-left-icon' : ''
                        } ${rightIcon ? 'ui-input--has-right-icon' : ''}`}
                    {...props}
                />
                {rightIcon && (
                    <div className="ui-input-icon ui-input-icon--right">
                        {rightIcon}
                    </div>
                )}
            </div>
            {error && <span className="ui-input-error-msg">{error}</span>}
        </div>
    );
};
