import React, { useState } from 'react';

interface TaskCheckboxProps {
  checked: boolean;
  color: string;
  size?: 'sm' | 'md';
  onChange: () => void;
  title?: string;
}

export const TaskCheckbox: React.FC<TaskCheckboxProps> = ({
  checked,
  color,
  size = 'md',
  onChange,
  title,
}) => {
  const [burstKey, setBurstKey] = useState(0);
  const dim = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!checked) setBurstKey((k) => k + 1);
    onChange();
  };

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      title={title || (checked ? 'Mark incomplete' : 'Mark complete')}
      onClick={handleClick}
      onMouseDown={(e) => e.preventDefault()} // Prevent focus jump / scroll nudges
      className={`group relative flex shrink-0 items-center justify-center rounded-full focus:outline-none ${dim}`}
    >
      {/* Subtle Google-like ripple ring on completion */}
      {checked && burstKey > 0 && (
        <span
          key={burstKey}
          className="animate-check-ripple pointer-events-none absolute inset-0 rounded-full"
          style={{ border: `2px solid ${color}` }}
        />
      )}

      {/* Circle / fill */}
      <span
        className={`relative flex h-full w-full items-center justify-center rounded-full border-2 transition-all duration-200 ${
          checked ? 'animate-check-pop border-transparent' : 'bg-transparent group-hover:scale-110'
        }`}
        style={{
          borderColor: checked ? color : `${color}aa`,
          backgroundColor: checked ? color : 'transparent',
          boxShadow: checked ? `0 0 12px -2px ${color}88` : undefined,
        }}
      >
        <svg
          viewBox="0 0 16 16"
          className={`${size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3'} transition-opacity duration-150 ${
            checked ? 'opacity-100' : 'opacity-0 group-hover:opacity-45'
          }`}
          fill="none"
          stroke={checked ? '#030712' : color}
          strokeWidth={checked ? 2.6 : 2.1}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3.2 8.4L6.6 11.6L12.8 4.8" className={checked ? 'animate-check-stroke' : ''} />
        </svg>
      </span>
    </button>
  );
};
