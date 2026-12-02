import { Component, createSignal, createEffect, createMemo, onCleanup, For, Show } from 'solid-js';
import type { SBMRate } from '../api';
import { SearchIcon, CheckIcon, MapPinIcon } from './Icons';
import { formatRp } from '../store/privacy';

interface CreatableSelectProps {
  value: string;
  onChange: (value: string, rate?: SBMRate) => void;
  options: SBMRate[];
  placeholder?: string;
  required?: boolean;
}

const CreatableSelect: Component<CreatableSelectProps> = (props) => {
  const [isOpen, setIsOpen] = createSignal(false);
  const [searchTerm, setSearchTerm] = createSignal('');
  const [activeIndex, setActiveIndex] = createSignal(-1);
  let containerRef: HTMLDivElement | undefined;
  let listRef: HTMLDivElement | undefined;

  createEffect(() => {
    setSearchTerm(props.value || '');
  });

  createEffect(() => {
    if (!isOpen()) {
      setActiveIndex(-1);
    }
  });

  const handleClickOutside = (e: MouseEvent) => {
    if (containerRef && !containerRef.contains(e.target as Node)) {
      setIsOpen(false);
    }
  };

  window.addEventListener('click', handleClickOutside);
  onCleanup(() => window.removeEventListener('click', handleClickOutside));

  const allItems = createMemo(() => {
    const items: { display: string; title: string; rate: SBMRate }[] = [];
    const rates = props.options || [];
    for (const r of rates) {
      if (r.kota && r.kota.length > 0) {
        for (const k of r.kota) {
          items.push({
            display: `${k}, ${r.provinsi}`,
            title: k,
            rate: r,
          });
        }
      } else if (r.ibukota) {
        items.push({
          display: `${r.ibukota}, ${r.provinsi}`,
          title: r.ibukota,
          rate: r,
        });
      }
      items.push({
        display: r.provinsi,
        title: r.provinsi,
        rate: r,
      });
    }
    return items;
  });

  const filtered = createMemo(() => {
    const q = searchTerm().toLowerCase().trim();
    if (!q) return allItems();
    return allItems().filter(
      (item) =>
        item.display.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q)
    );
  });

  const exactMatch = createMemo(() => {
    const q = searchTerm().toLowerCase().trim();
    return allItems().some(
      (item) =>
        item.display.toLowerCase() === q ||
        item.title.toLowerCase() === q
    );
  });

  const handleSelect = (item: { display: string; rate: SBMRate }) => {
    setSearchTerm(item.display);
    props.onChange(item.display, item.rate);
    setIsOpen(false);
  };

  const handleCreateCustom = () => {
    const val = searchTerm().trim();
    if (!val) return;
    props.onChange(val, undefined);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} style="position: relative; width: 100%;">
      <div style="position: relative; display: flex; align-items: center;">
        <input
          type="text"
          class="form-control"
          style="padding-right: 2.25rem;"
          value={searchTerm()}
          placeholder={props.placeholder || 'Ketik atau pilih kota / provinsi tujuan...'}
          required={props.required}
          onFocus={() => setIsOpen(true)}
          onInput={(e) => {
            setSearchTerm(e.currentTarget.value);
            props.onChange(e.currentTarget.value, undefined);
            setIsOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            const list = filtered();
            if (e.key === 'Escape') {
              setIsOpen(false);
              return;
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!isOpen()) setIsOpen(true);
              if (list.length > 0) {
                const next = activeIndex() < list.length - 1 ? activeIndex() + 1 : 0;
                setActiveIndex(next);
                const el = listRef?.querySelectorAll<HTMLButtonElement>('[data-option-idx]')[next];
                el?.scrollIntoView({ block: 'nearest' });
              }
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (!isOpen()) setIsOpen(true);
              if (list.length > 0) {
                const prev = activeIndex() > 0 ? activeIndex() - 1 : list.length - 1;
                setActiveIndex(prev);
                const el = listRef?.querySelectorAll<HTMLButtonElement>('[data-option-idx]')[prev];
                el?.scrollIntoView({ block: 'nearest' });
              }
              return;
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              if (list.length > 0) {
                const idx = activeIndex() >= 0 && activeIndex() < list.length ? activeIndex() : 0;
                handleSelect(list[idx]);
              } else {
                handleCreateCustom();
              }
            }
          }}
        />
        <span
          style="position: absolute; right: 0.75rem; color: var(--text-muted); pointer-events: none; display: flex; align-items: center;"
        >
          <MapPinIcon size={16} />
        </span>
      </div>

      <Show when={isOpen()}>
        <div
          ref={listRef}
          class="dropdown-popover"
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: '0',
            right: '0',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-hover)',
            'border-radius': '14px',
            'box-shadow': '0 10px 28px rgba(17, 28, 24, 0.12)',
            'max-height': '240px',
            'overflow-y': 'auto',
            'z-index': '100',
            padding: '0.375rem',
          }}
        >
          <Show when={searchTerm().trim() && !exactMatch()}>
            <button
              type="button"
              class="dropdown-item-btn"
              onClick={handleCreateCustom}
              style={{
                width: '100%',
                'text-align': 'left',
                padding: '0.625rem 0.75rem',
                border: 'none',
                background: 'var(--sky-bg)',
                color: 'var(--sky)',
                'font-size': '0.8125rem',
                'border-radius': '8px',
                cursor: 'pointer',
                'margin-bottom': '0.25rem',
                display: 'flex',
                'align-items': 'center',
                gap: '0.5rem',
              }}
            >
              <span>+ Gunakan kota kustom:</span>
              <strong>"{searchTerm().trim()}"</strong>
            </button>
          </Show>

          <Show
            when={filtered().length > 0}
            fallback={
              !searchTerm().trim() ? (
                <div style="padding: 0.75rem; text-align: center; color: var(--text-muted); font-size: var(--text-sm);">
                  Ketik nama kota atau pilih dari daftar tarif wilayah
                </div>
              ) : null
            }
          >
            <For each={filtered()}>
              {(item, idx) => {
                const isSelected = () => props.value === item.display || props.value === item.title;
                const isHighlighted = () => activeIndex() === idx();
                return (
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected()}
                    data-option-idx={idx()}
                    class="dropdown-item-btn"
                    onClick={() => handleSelect(item)}
                    onMouseEnter={() => setActiveIndex(idx())}
                    style={{
                      width: '100%',
                      'text-align': 'left',
                      padding: '0.5rem 0.75rem',
                      border: 'none',
                      background: isSelected()
                        ? 'var(--accent-tint)'
                        : isHighlighted()
                        ? 'var(--bg-canvas)'
                        : 'transparent',
                      color: isSelected() ? 'var(--text-primary)' : 'var(--text-secondary)',
                      'font-size': 'var(--text-sm)',
                      'border-radius': '8px',
                      cursor: 'pointer',
                      display: 'flex',
                      'align-items': 'center',
                      'justify-content': 'space-between',
                      transition: 'background-color var(--dur-fast) var(--ease-out)',
                    }}
                  >
                    <div>
                      <div style="font-weight: 600; color: var(--text-primary);">
                        {item.title}
                        <Show when={item.title !== item.rate.provinsi}>
                          <span style="font-weight: 400; color: var(--text-secondary); font-size: var(--text-sm); margin-left: 0.375rem;">
                            ({item.rate.provinsi})
                          </span>
                        </Show>
                      </div>
                      <div style="font-size: var(--text-sm); color: var(--text-muted);">
                        Uang Harian: <span class="amount text-emerald">{formatRp(item.rate.uang_harian)}</span> / hari
                      </div>
                    </div>
                    <Show when={isSelected()}>
                      <CheckIcon size={14} class="text-sky" />
                    </Show>
                  </button>
                );
              }}
            </For>
          </Show>
        </div>
      </Show>
    </div>
  );
};

export default CreatableSelect;
