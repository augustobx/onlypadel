'use client';

import { useState } from 'react';
import { InstagramIcon } from './InstagramIcon';
import FreeSlotsPosterModal from './FreeSlotsPosterModal';

interface FreeSlotsPosterButtonProps {
  initialDateStr?: string;
  label?: string;
  variant?: 'gradient' | 'dark';
  className?: string;
}

export default function FreeSlotsPosterButton({
  initialDateStr,
  label = 'Placa IG · Turnos Libres',
  variant = 'gradient',
  className = '',
}: FreeSlotsPosterButtonProps) {
  const [open, setOpen] = useState(false);

  const baseStyles =
    variant === 'dark'
      ? 'bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 hover:opacity-95 text-white px-4 py-2.5 rounded-xl font-bold text-xs md:text-sm transition-all shadow-md flex items-center gap-2'
      : 'bg-gradient-to-r from-amber-500 via-pink-500 to-purple-600 hover:opacity-95 text-white px-4 py-2.5 rounded-2xl font-black text-xs md:text-sm transition-all shadow-md flex items-center gap-2 active:scale-95';

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${baseStyles} ${className}`}>
        <InstagramIcon className="w-4 h-4 shrink-0" />
        <span>{label}</span>
      </button>

      <FreeSlotsPosterModal
        open={open}
        onClose={() => setOpen(false)}
        initialDateStr={initialDateStr}
      />
    </>
  );
}
