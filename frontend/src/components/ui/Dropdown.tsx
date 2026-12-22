import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  /** Optional leading visual (icon, emoji, colored dot). */
  icon?: React.ReactNode;
  /** Optional muted hint shown on the right. */
  hint?: string;
}

interface DropdownProps {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  title?: string;
  ariaLabel?: string;
  /** Class applied to the trigger button. */
  className?: string;
  /** Minimum menu width in pixels. */
  menuWidth?: number;
  disabled?: boolean;
}

interface MenuPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

const MENU_GAP = 6;
const VIEWPORT_PADDING = 8;

export const Dropdown: React.FC<DropdownProps> = ({
  value,
  options,
  onChange,
  title,
  ariaLabel,
  className = '',
  menuWidth,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const selected = options[selectedIndex];

  const reposition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(
      Math.max(rect.width, menuWidth ?? 0),
      window.innerWidth - VIEWPORT_PADDING * 2
    );
    const desiredHeight = Math.min(options.length * 36 + 12, 288);
    const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP - VIEWPORT_PADDING;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_PADDING;
    const placeAbove = spaceBelow < Math.min(desiredHeight, 160) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(80, Math.min(288, placeAbove ? spaceAbove : spaceBelow));
    const height = Math.min(desiredHeight, maxHeight);
    let left = rect.left;
    if (left + width > window.innerWidth - VIEWPORT_PADDING) {
      left = window.innerWidth - VIEWPORT_PADDING - width;
    }
    left = Math.max(VIEWPORT_PADDING, left);
    const top = placeAbove
      ? Math.max(VIEWPORT_PADDING, rect.top - MENU_GAP - height)
      : rect.bottom + MENU_GAP;
    setPosition({ left, top, width, maxHeight });
  }, [menuWidth, options.length]);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        triggerRef.current?.focus();
      }
    };
    const onViewportChange = () => reposition();
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, close, reposition]);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    setActiveIndex(selectedIndex);
    reposition();
    // Run again after the menu mounts so measurements settle.
    const frame = window.requestAnimationFrame(() => {
      reposition();
      itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reposition]);

  const choose = (next: string) => {
    if (next !== value) onChange(next);
    close();
    triggerRef.current?.focus();
  };

  const move = (delta: number) => {
    if (!options.length) return;
    setActiveIndex((idx) => {
      const next = Math.min(options.length - 1, Math.max(0, idx + delta));
      itemRefs.current[next]?.scrollIntoView({ block: 'nearest' });
      return next;
    });
  };

  const onTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        move(-1);
        break;
      case 'Home':
        e.preventDefault();
        move(-options.length);
        break;
      case 'End':
        e.preventDefault();
        move(options.length);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (options[activeIndex]) choose(options[activeIndex].value);
        break;
      case 'Tab':
        close();
        break;
      default:
        break;
    }
  };

  const menu =
    open && position
      ? createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel || title}
            style={{
              position: 'fixed',
              left: position.left,
              top: position.top,
              width: position.width,
              maxHeight: position.maxHeight,
            }}
            className="animate-dropdown-in z-[400] overflow-y-auto rounded-xl border border-slate-700 bg-[#0b0f19]/98 p-1.5 shadow-2xl shadow-black/80 backdrop-blur-xl"
          >
            {options.map((option, idx) => {
              const isSelected = option.value === value;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={option.value || '__empty__'}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => choose(option.value)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    isActive ? 'bg-indigo-600/20 text-white' : 'text-slate-300'
                  } ${isSelected ? 'font-semibold' : ''}`}
                >
                  {option.icon && (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center">{option.icon}</span>
                  )}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.hint && (
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">{option.hint}</span>
                  )}
                  <Check
                    size={13}
                    className={`shrink-0 text-indigo-300 ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                  />
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        title={title}
        aria-label={ariaLabel || title}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={onTriggerKeyDown}
        className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#030712] px-2.5 py-1.5 text-left text-xs text-slate-200 outline-none transition hover:border-slate-700 focus:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 ${
          open ? 'border-indigo-500' : ''
        } ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected?.icon && (
            <span className="flex h-4 w-4 shrink-0 items-center justify-center">{selected.icon}</span>
          )}
          <span className="truncate">{selected?.label ?? ''}</span>
        </span>
        <ChevronDown
          size={13}
          className={`shrink-0 text-slate-500 transition-transform duration-200 ${open ? 'rotate-180 text-indigo-300' : ''}`}
        />
      </button>
      {menu}
    </>
  );
};
