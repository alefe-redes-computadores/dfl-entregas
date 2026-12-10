'use client';

import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  MapPin,
  Phone,
  User,
} from 'lucide-react';

import type { Customer } from '@/types';
import { customerPhones, customerAddresses, customerPhoneMatches } from '@/lib/customer-contact-book';
import {
  normalizeCustomerAddress,
  normalizeCustomerName,
  normalizeCustomerPhone,
  sameCustomerIdentityAddress,
} from '@/lib/customer-identity';

interface CustomerAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (customer: Customer, typedQuery?: string) => void;
  customers: Customer[];
  addressContext?: string;
  strictMatch?: boolean;
}

export function CustomerAutocomplete({
  value,
  onChange,
  onSelect,
  customers,
  addressContext,
  strictMatch = false,
}: CustomerAutocompleteProps) {
  const [showSuggestions, setShowSuggestions] =
    useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const deferredQuery = useDeferredValue(value);
  const closeSuggestions = () => {
    setShowSuggestions(false);
  };

  const openSuggestions = () => {
    setShowSuggestions(true);
  };

  const suggestions = useMemo(() => {
    const nameQuery = normalizeCustomerName(deferredQuery);
    const phoneQuery = normalizeCustomerPhone(deferredQuery);
    const addressQuery = normalizeCustomerAddress(deferredQuery);

    if (
      nameQuery.length < 2 &&
      phoneQuery.length < 3 &&
      addressQuery.length < 2
    ) {
      return [];
    }

    // No iFood nao sugerir homonimos nem contatos apenas parecidos:
    // comparar nome inteiro e endereco ANTES de ranquear resultados.
    const candidates = strictMatch
      ? customers.filter((customer) =>
          !customer.merged_into &&
          normalizeCustomerName(customer.name) === nameQuery &&
          Boolean(addressContext) &&
          customerAddresses(customer).some((entry) =>
            sameCustomerIdentityAddress(entry.address, addressContext)))
      : customers.filter(customer => !customer.merged_into);

    return candidates
      .map((customer) => {
        const customerName = normalizeCustomerName(
          customer.name,
        );

        const customerPhone = normalizeCustomerPhone(customer.phone);

        const customerAddress =
          normalizeCustomerAddress(customer.address);

        let score = 0;

        if (nameQuery) {
          if (customerName === nameQuery) score += 100;
          else if (customerName.startsWith(nameQuery))
            score += 70;
          else if (customerName.includes(nameQuery))
            score += 50;
        }

        if (
          phoneQuery.length >= 3 &&
          customerPhoneMatches(customer, deferredQuery)
        ) {
          score += 80;
        }

        if (
          addressQuery.length >= 4 &&
          customerAddresses(customer).some(item=>normalizeCustomerAddress(item.address).includes(addressQuery))
        ) {
          score += 30;
        }

        return { customer, score };
      })
      .filter((item) => item.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.customer.name.localeCompare(
            b.customer.name,
            'pt-BR',
          ),
      )
      .slice(0, 6)
      .map((item) => item.customer);
  }, [customers, deferredQuery, addressContext, strictMatch]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    }

    document.addEventListener(
      'mousedown',
      handleClickOutside,
    );

    return () => {
      document.removeEventListener(
        'mousedown',
        handleClickOutside,
      );
    };
  }, []);

  function handleSelect(customer: Customer) {
    if (customer.merged_into || !customers.some(current => current.id === customer.id && !current.merged_into)) {
      setShowSuggestions(false);
      return;
    }
    const typedQuery = value;
    onChange(customer.name);
    onSelect?.(customer, typedQuery);
    setShowSuggestions(false);
  }

  return (
    <div
      ref={wrapperRef}
      className="relative flex flex-col gap-2"
    >
      <label className="text-sm font-semibold text-zinc-400">
        Nome do Cliente
      </label>

      <div className="relative">
        <User
          size={18}
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"
        />

        <input
          type="text"
          placeholder="Ex: João Silva ou (34) 9..."
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            openSuggestions();
          }}
          onFocus={openSuggestions}
          className="h-14 w-full rounded-2xl border border-zinc-800 bg-zinc-900/50 pl-11 pr-4 text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-emerald-500 focus:outline-none"
          autoComplete="off"
        />
      </div>

      {strictMatch && !!value.trim() && (
        <p className="text-[10px] font-medium text-zinc-500" role="status">
          iFood: cadastro sugerido apenas com nome e endereço completos iguais.
        </p>
      )}
      {showSuggestions && deferredQuery === value && suggestions.length > 0 && (
        <div className="absolute top-full z-30 mt-1 max-h-72 w-full divide-y divide-zinc-800/60 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900/95 shadow-2xl backdrop-blur-xl">
          {suggestions.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => handleSelect(customer)}
              className="flex w-full flex-col px-4 py-3.5 text-left transition-colors focus-visible:bg-zinc-800 active:bg-zinc-800"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-bold text-zinc-100">
                  {customer.name}
                </span>

                {customerPhones(customer).length>0 && (
                  <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-400">
                    <Phone size={10} />
                    {(customerPhones(customer).find(item => {
                      const queryDigits = value.replace(/\D/g, '');
                      return queryDigits.length >= 3 && item.number.replace(/\D/g, '').includes(queryDigits);
                    }) || customerPhones(customer)[0]).number}{customerPhones(customer).length>1?' · + contatos':''}
                  </span>
                )}
              </div>

              {customerAddresses(customer).length>0 && (
                <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-400">
                  <MapPin
                    size={11}
                    className="shrink-0 text-zinc-500"
                  />
                  {(customerAddresses(customer).find(item => normalizeCustomerAddress(item.address).includes(normalizeCustomerAddress(value)) && value.trim().length >= 4) || customerAddresses(customer)[0]).address}{customerAddresses(customer).length>1?' · + endereços':''}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={closeSuggestions}
            className="sticky bottom-0 w-full border-t border-zinc-800 bg-zinc-950 px-4 py-3 text-left text-xs font-bold text-violet-300"
          >
            Continuar com um novo cliente
          </button>
        </div>
      )}
    </div>
  );
}
