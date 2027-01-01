// components/deliveries/AddressAutocomplete.tsx
'use client';

import { operationRegion } from '@/lib/operation-region';
import { CLIPBOARD_MANUAL_HINT, readClipboard } from '@/lib/native/clipboard';
import {
  ClipboardPaste,
  Map as MapIcon,
  Loader2,
  MapPin,
  Mic,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
} from 'react';
import { toast } from '@/lib/operational-toast';

import {
  cancelAddressAutocompleteSession,
  fetchAddressSuggestions,
  resolveAddressSuggestion,
  type AddressSuggestion,
} from '@/lib/address-autocomplete';

interface AddressAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  /** Bairro da sugestão selecionada; conservado no pedido ao salvar. */
  onNeighborhoodResolved?: (neighborhood: string) => void;
  placeholder?: string;
  label?: string;
  onMapsLinkDetected?: (url: string) => void;
  localityHint?: string;
  /** V31: terceiro atalho, abre a conferência do ponto no mapa quando a tela a oferece. */
  onLocation?: () => void;
}

const GOOGLE_MAPS_URL =
  /https?:\/\/(?:www\.)?(?:google\.[^/\s]+\/maps|maps\.app\.goo\.gl)\/\S+/i;

const normalizeInput = (raw: string) =>
  raw
    .replace(/\r?\n+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/,\s*,+/g, ', ')
    .trim();

export function AddressAutocomplete({
  value,
  onChange,
  onNeighborhoodResolved,
  placeholder = 'Ex: Major Gote, 123',
  label = 'Rua e Número*',
  onMapsLinkDetected,
  localityHint = `Busca priorizada em ${operationRegion().city} · ${operationRegion().uf}`,
  onLocation,
}: AddressAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [searchUnavailable, setSearchUnavailable] = useState(false);

  const requestId = useRef(0);
  const selectedValue = useRef('');

  const hasAddress = value.trim().length > 0;
  const hasNumber = /\d+[A-Za-z]?\b/.test(value);

  useEffect(() => {
    const query = value.trim();

    if (
      !isFocused ||
      query.length < 3 ||
      query === selectedValue.current
    ) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const currentRequest = ++requestId.current;

    const timer = window.setTimeout(async () => {
      setIsSearching(true);

      try {
        const next = await fetchAddressSuggestions(query);

        if (currentRequest !== requestId.current) return;

        setSuggestions(next);
        setSearchUnavailable(false);
      } catch (error) {
        if (currentRequest !== requestId.current) return;

        console.error('Autocomplete de endereço indisponível:', error);
        setSuggestions([]);
        setSearchUnavailable(true);
      } finally {
        if (currentRequest === requestId.current) {
          setIsSearching(false);
        }
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [isFocused, value]);

  useEffect(
    () => () => cancelAddressAutocompleteSession(),
    [],
  );

  const handleMicClick = () => {
    toast.info('Use o ditado do teclado', {
      description:
        'Toque no campo e use o microfone do teclado do celular.',
    });
  };

  const handlePaste = async () => {
    const read = await readClipboard();
    if (read.state === 'unavailable') { toast.error('Não foi possível acessar a área de transferência.', { description: CLIPBOARD_MANUAL_HINT }); return; }
    if (read.state === 'empty') { toast.info('A área de transferência está vazia.'); return; }
    const previous = value;
    const undo = previous.trim() ? { action: { label: 'Desfazer', onClick: () => onChange(previous) } } : {};
      const text = read.text.trim();

      const mapsMatch = text.match(GOOGLE_MAPS_URL);

      if (mapsMatch && onMapsLinkDetected) {
        const withoutLink = normalizeInput(
          text.replace(mapsMatch[0], ''),
        );

        if (withoutLink) onChange(withoutLink);
        onMapsLinkDetected(mapsMatch[0]);

        toast.success('Link do Maps identificado', {
          description: 'A referência foi vinculada à entrega.',
        });
        return;
      }

      onChange(normalizeInput(text));
      toast.success('Endereço colado.', undo);
  };

  const selectSuggestion = async (
    suggestion: AddressSuggestion,
  ) => {
    const selectedRequest = ++requestId.current;
    setIsResolving(true);

    try {
      const resolved =
        await resolveAddressSuggestion(suggestion);

      if (selectedRequest !== requestId.current) return; // Digitação posterior nunca é sobrescrita pela API.
      const nextAddress =
        resolved.address || resolved.formattedAddress;

      selectedValue.current = nextAddress;
      onChange(nextAddress);
      onNeighborhoodResolved?.(resolved.neighborhood || '');

      if (resolved.mapsLink && onMapsLinkDetected) {
        onMapsLinkDetected(resolved.mapsLink);
      }

      setSuggestions([]);
      setIsFocused(false);

      const extras = [
        resolved.neighborhood,
        resolved.postalCode
          ? `CEP ${resolved.postalCode}`
          : undefined,
      ].filter(Boolean);

      toast.success('Endereço localizado', {
        description: extras.length
          ? extras.join(' · ')
          : 'Localização vinculada à entrega.',
      });
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível usar esta sugestão.',
      );
    } finally {
      if (selectedRequest === requestId.current) setIsResolving(false);
    }
  };

  const clear = () => {
    requestId.current += 1;
    selectedValue.current = '';
    setSuggestions([]);
    cancelAddressAutocompleteSession();
    onChange('');
  };

  return (
    <div className="relative flex w-full flex-col gap-2">
      <div className="flex items-end justify-between gap-3">
        <div>
          {label && (
            <label className="text-sm font-semibold text-zinc-400">
              {label}
            </label>
          )}
          <p className="mt-0.5 text-[11px] font-medium text-zinc-600">
            {localityHint}
          </p>
        </div>

      </div>

      <div className="relative">
        <MapPin
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-600"
        />

        <textarea
          rows={2}
          value={value}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setIsFocused(false), 180);
          }}
          onChange={(event) => {
            requestId.current += 1;
            selectedValue.current = '';
            onChange(event.target.value.replace(/\n+/g, ' '));
          }}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          className="min-h-[68px] w-full resize-none rounded-2xl border border-zinc-800 bg-zinc-900/50 py-3 pl-10 pr-20 text-sm text-zinc-100 outline-none placeholder:text-zinc-700 focus:border-emerald-500"
        />

        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {(isSearching || isResolving) && (
            <Loader2
              size={15}
              className="animate-spin text-emerald-400"
            />
          )}

          {hasAddress && !isResolving && (
            <button
              type="button"
              onClick={clear}
              className="grid h-8 w-8 place-items-center rounded-lg text-zinc-600 active:bg-zinc-800"
              aria-label="Limpar endereço"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <div className={`grid gap-2 ${onLocation ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {([['Colar endereço', 'Colar', ClipboardPaste, handlePaste], ['Ditado', 'Ditado', Mic, handleMicClick], ...(onLocation ? [['Conferir localização', 'Localização', MapIcon, onLocation] as const] : [])] as const).map(([name, text, Icon, action]) => (
          <button key={name} type="button" onClick={action} aria-label={name}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-zinc-900 text-xs font-semibold text-zinc-300 active:bg-zinc-800">
            <Icon size={17} className="text-amber-300" aria-hidden="true" />{text}
          </button>
        ))}
      </div>

      {isFocused && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/50">
          <div className="flex items-center gap-2 border-b border-zinc-900 px-3 py-2 text-[11px] font-black text-zinc-600">
            <Search size={11} />
            Sugestões em {operationRegion().city}
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion.id}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectSuggestion(suggestion)}
                disabled={isResolving}
                className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left active:bg-zinc-900 disabled:opacity-50"
              >
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-400">
                  <Navigation size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold leading-relaxed text-zinc-200">
                    {suggestion.primary || suggestion.label}
                  </span>
                  {suggestion.secondary && (
                    <span className="mt-0.5 block text-[11px] font-medium text-zinc-500">
                      {suggestion.secondary}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>

          <div className="border-t border-zinc-900 px-3 py-2 text-center text-[11px] text-zinc-700">
            Geoapify · seleção gera localização da entrega
          </div>
        </div>
      )}

      {searchUnavailable && isFocused && value.trim().length >= 3 && (
        <p className="px-1 text-[11px] text-amber-500/80">
          Sugestões online indisponíveis. Você ainda pode digitar o endereço manualmente.
        </p>
      )}

      {hasAddress && !hasNumber && (
        <p className="flex items-center gap-1.5 px-1 text-[11px] font-medium text-amber-400/80">
          <MapPin size={11} />
          Confira o número antes de salvar.
        </p>
      )}
    </div>
  );
}
