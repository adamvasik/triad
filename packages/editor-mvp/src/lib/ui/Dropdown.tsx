import React, { useState, useRef, useEffect } from 'react';

export interface DropdownOption {
    label: string;
    value: string | number;
}

export interface DropdownProps {
    options: DropdownOption[];
    value?: string | number;
    onChange: (value: string | number) => void;
    placeholder?: string;
    className?: string;
    label?: string;
}

export const Dropdown: React.FC<DropdownProps> = ({
    options,
    value,
    onChange,
    placeholder = 'Select an option',
    className = '',
    label,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const selectedOption = options.find((opt) => opt.value === value);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const handleSelect = (option: DropdownOption) => {
        onChange(option.value);
        setIsOpen(false);
    };

    return (
        <div className={`ui-input-wrapper ${className}`} ref={dropdownRef}>
            {label && <label className="ui-input-label">{label}</label>}
            <div className="ui-dropdown">
                <div
                    className="ui-dropdown-trigger"
                    onClick={() => setIsOpen(!isOpen)}
                    tabIndex={0}
                    role="button"
                    aria-haspopup="listbox"
                    aria-expanded={isOpen}
                >
                    <span className="ui-dropdown-trigger-label">
                        {selectedOption ? selectedOption.label : placeholder}
                    </span>
                    <span style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
                        ▼
                    </span>
                </div>
                {isOpen && (
                    <div className="ui-dropdown-menu" role="listbox">
                        {options.map((option) => (
                            <div
                                key={option.value}
                                className={`ui-dropdown-item ${option.value === value ? 'ui-dropdown-item--selected' : ''
                                    }`}
                                onClick={() => handleSelect(option)}
                                role="option"
                                aria-selected={option.value === value}
                            >
                                {option.label}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};
