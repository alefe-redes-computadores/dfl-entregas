'use client';
import { useMemo, useState } from 'react';

interface Props {
  photoURL?: string | null;
  fallbackPhotoURLs?: readonly string[];
  name?: string | null;
  className?: string;
  fallbackClassName?: string;
  alt?: string;
}

function initials(name?: string | null) {
  const parts = (name || 'DFL').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'DF';
  const first = parts[0]?.[0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] || '' : '';
  return `${first}${last}`.toLocaleUpperCase('pt-BR');
}

export function UserAvatar({ photoURL, fallbackPhotoURLs=[], name, className='h-full w-full', fallbackClassName='', alt='Foto do perfil' }: Props) {
  const urls=[...new Set([photoURL,...fallbackPhotoURLs].filter((v):v is string=>Boolean(v)))];
  const signature=JSON.stringify(urls);
  const [failed,setFailed]=useState<{signature:string;urls:string[]}>({signature,urls:[]});
  const failedURLs=failed.signature===signature?failed.urls:[];
  const current=urls.find(url=>!failedURLs.includes(url));
  const fallback = useMemo(() => initials(name), [name]);

  if (current) {
    return <img key={current} src={current} alt={alt} referrerPolicy="no-referrer" className={`${className} object-cover`} onError={() => setFailed(old=>({signature,urls:[...(old.signature===signature?old.urls:[]),current]}))} />;
  }

  return <div aria-label={alt} className={`flex ${className} items-center justify-center bg-gradient-to-br from-emerald-500 to-emerald-700 font-heading font-black text-white ${fallbackClassName}`}>{fallback}</div>;
}
