import React from 'react';
import { Plus } from 'lucide-react';

const DEFAULT_EMOJIS = ['❤️','😆','😮','😢','😡','👍'];

interface Props {
  onSelect: (emoji: string) => void;
  compact?: boolean;
}

export default function ReactionBar({ onSelect, compact }: Props) {
  return (
    <div className="inline-flex items-center gap-3 bg-slate-800 text-white p-2 rounded-full shadow-lg">
      {DEFAULT_EMOJIS.map(e => (
        <button
          key={e}
          onClick={() => onSelect(e)}
          className={"p-1 rounded-full hover:scale-110 transform transition-all duration-150"}
          aria-label={`React ${e}`}
          title={e}
        >
          <span className="text-2xl leading-none">{e}</span>
        </button>
      ))}

    </div>
  );
}
