import React, { useState, useRef, useEffect } from 'react';
import { DropdownOption } from './Dropdown';

export interface SearchDropdownProps {
    options: DropdownOption[];
    value?: string | number;
    onChange: (value: string | number) => void;
    placeholder?: string;
    searchPlaceholder?: string;
    className?: string;
    label?: string;
    onSearch?: (query: string) => void;
}

export const SearchDropdown: React.FC<SearchDropdownProps> = ({
    options,
    value,
    onChange,
    placeholder = 'Select an option',
    searchPlaceholder = 'Search...',
    className = '',
    label,
    onSearch,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const dropdownRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const selectedOption = options.find((opt) => opt.value === value);

    // Filter options locally if onSearch is not provided, otherwise rely on parent to filter options
    const filteredOptions = onSearch
        ? options
        : options.filter((opt) =>
            opt.label.toLowerCase().includes(searchQuery.toLowerCase())
        );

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

    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isOpen]);

    const handleSelect = (option: DropdownOption) => {
        onChange(option.value);
        setIsOpen(false);
        setSearchQuery('');
        if (onSearch) onSearch('');
    };

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const query = e.target.value;
        setSearchQuery(query);
        if (onSearch) onSearch(query);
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
                    <div className="ui-dropdown-menu" role="listbox" style={{ overflow: 'hidden' }}>
                        <div style={{ borderBottom: '1px solid var(--ui-border)' }}>
                            <input
                                ref={inputRef}
                                type="text"
                                className="ui-search-dropdown-input"
                                placeholder={searchPlaceholder}
                                value={searchQuery}
                                onChange={handleSearchChange}
                                onClick={(e) => e.stopPropagation()}
                            />
                        </div>
                        <div style={{ maxHeight: '150px', overflowY: 'auto' }}>
                            {filteredOptions.length > 0 ? (
                                filteredOptions.map((option) => (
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
                                ))
                            ) : (
                                <div className="ui-dropdown-item" style={{ color: '#999', cursor: 'default' }}>
                                    No results found
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
