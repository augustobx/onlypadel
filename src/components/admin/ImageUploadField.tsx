'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { Upload, X, Loader2, ImageIcon, Link2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ImageUploadFieldProps {
  id: string;
  name: string;
  label: string;
  description?: string;
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
  folderType?: string;
  previewHeightClass?: string;
  previewContain?: boolean;
}

export default function ImageUploadField({
  id,
  name,
  label,
  description,
  value,
  onChange,
  placeholder = 'https://... o subí una imagen desde tu dispositivo',
  folderType = 'branding',
  previewHeightClass = 'h-28',
  previewContain = false,
}: ImageUploadFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const hasValidPreview = /^(https?:\/\/|\/|data:image\/)/i.test((value || '').trim());

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('La imagen supera el máximo de 5 MB.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('type', folderType);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.url) {
        setError(json.error || 'No se pudo subir la imagen.');
      } else {
        onChange(json.url);
      }
    } catch {
      setError('Error de conexión al subir la imagen.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-[var(--color-primary)]" />
          {label}
        </Label>
        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--color-primary)] text-[var(--color-primary-foreground)] text-[11px] font-bold hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 shadow-xs"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Subiendo...
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5" /> Subir imagen
              </>
            )}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-rose-500 hover:bg-rose-500/10 border border-rose-500/20 transition-colors"
              title="Quitar imagen"
            >
              <X className="w-3.5 h-3.5" /> Quitar
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          id={id}
          name={name}
          value={value}
          onChange={(e) => {
            setError('');
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          className="rounded-xl pl-8 text-xs font-medium"
        />
      </div>

      {error && (
        <p className="text-[11px] font-bold text-rose-500">⚠️ {error}</p>
      )}

      {hasValidPreview && (
        <div className={`relative w-full ${previewHeightClass} rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/80 flex items-center justify-center`}>
          <Image
            src={value}
            alt={label}
            fill
            unoptimized
            className={previewContain ? 'object-contain p-3' : 'object-cover'}
          />
        </div>
      )}

      {description && (
        <p className="text-[11px] text-slate-400 leading-relaxed">{description}</p>
      )}
    </div>
  );
}
