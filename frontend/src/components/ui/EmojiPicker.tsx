import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';

const EMOJI_GROUPS = [
  { id: 'Work', items: ['🚀', '🪐', '💻', '📱', '🛠️', '⚙️', '🧪', '🧠', '📊', '📈', '💡', '📝', '📚', '🗂️', '📌', '🎯', '🏗️', '🧩', '🔌', '🗄️', '🖥️', '🔬', '📐', '🧭', '🔭', '📡', '🧬', '⚡'] },
  { id: 'Life', items: ['🏠', '🌿', '☕', '🍵', '🍎', '🥗', '🏃', '🏋️', '🧘', '🎧', '🎵', '🎮', '✈️', '🗺️', '🌍', '💰', '🛒', '🎁', '❤️', '💜', '💙', '💚', '💛', '🧡', '🌙', '☀️', '⭐', '🔥'] },
  { id: 'Art',  items: ['🎨', '✏️', '🖊️', '🎬', '📸', '🎤', '📖', '📓', '📎', '🔍', '🔗', '🏷️', '📦', '✉️', '🌈', '🔮', '🪄', '🎭', '🎲', '🛸', '⚛️', '🌊', '🎉', '💎', '🏆', '🏁', '⏰', '✨'] },
];

interface EmojiPickerProps {
  isOpen: boolean;
  anchorRect: DOMRect | null;
  onSelect: (emoji: string) => void;
  onClear?: () => void;
  onClose: () => void;
}

export const EmojiPicker: React.FC<EmojiPickerProps> = ({
  isOpen,
  anchorRect,
  onSelect,
  onClear,
  onClose,
}) => {
  const [groupIdx, setGroupIdx] = useState(0);
  const [custom, setCustom] = useState('');
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !anchorRect) return null;

  const width = 296;
  const height = 276;
  const left = Math.max(10, Math.min(anchorRect.left, window.innerWidth - width - 10));
  const top = anchorRect.bottom + 8 + height > window.innerHeight
    ? Math.max(10, anchorRect.top - height - 8)
    : anchorRect.bottom + 8;

  const applyCustom = () => {
    const val = custom.trim();
    if (!val) return;
    // Array.from keeps multi-codepoint emojis (e.g. flags, skin tones) intact.
    onSelect(Array.from(val).slice(0, 4).join(''));
    setCustom('');
    onClose();
  };

  return (
    <div
      ref={popRef}
      style={{ top, left, width }}
      className="animate-modal-pop fixed z-[300] rounded-2xl border border-slate-700 bg-[#070b14]/95 p-3 shadow-2xl shadow-black/80 backdrop-blur-xl"
    >
      <div className="mb-2 flex items-center gap-1.5">
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && applyCustom()}
          placeholder="Paste any emoji..."
          className="flex-1 rounded-lg border border-slate-800 bg-[#0b0f19] px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-500"
        />
        <button
          type="button"
          onClick={applyCustom}
          className="rounded-lg bg-indigo-600/20 p-1.5 text-indigo-300 transition hover:bg-indigo-600/35"
          title="Use custom emoji"
        >
          <Sparkles size={14} />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <X size={14} />
        </button>
      </div>

      <div className="mb-2 flex items-center gap-1 border-b border-slate-800 pb-2">
        {EMOJI_GROUPS.map((g, idx) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGroupIdx(idx)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              groupIdx === idx ? 'bg-indigo-600/25 text-indigo-200' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {g.id}
          </button>
        ))}
        {onClear && (
          <button
            type="button"
            onClick={() => { onClear(); onClose(); }}
            className="ml-auto rounded-lg px-2 py-1 text-[11px] font-medium text-rose-300 transition hover:bg-rose-950/50"
          >
            Remove
          </button>
        )}
      </div>

      <div className="grid max-h-44 grid-cols-7 gap-1 overflow-y-auto">
        {EMOJI_GROUPS[groupIdx].items.map((em) => (
          <button
            key={em}
            type="button"
            onClick={() => { onSelect(em); onClose(); }}
            className="font-emoji flex h-9 items-center justify-center rounded-lg text-lg transition hover:scale-110 hover:bg-indigo-600/25"
          >
            {em}
          </button>
        ))}
      </div>
    </div>
  );
};
