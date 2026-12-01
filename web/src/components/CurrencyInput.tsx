import { Component } from 'solid-js';

interface CurrencyInputProps {
  id?: string;
  value: string;
  onInput: (rawDigits: string) => void;
  placeholder?: string;
  allowEmpty?: boolean;
  compact?: boolean;
  large?: boolean;
  required?: boolean;
  class?: string;
  style?: string;
}

const formatThousands = (raw: string, allowEmpty?: boolean): string => {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return allowEmpty ? '' : '0';
  return new Intl.NumberFormat('id-ID').format(parseInt(digits, 10));
};

/**
 * Formatted Rupiah numeric input with automatic Indonesian thousand separators.
 */
const CurrencyInput: Component<CurrencyInputProps> = (props) => {
  const handleInput = (e: InputEvent & { currentTarget: HTMLInputElement }) => {
    const digits = e.currentTarget.value.replace(/\D/g, '');
    const normalized = digits.replace(/^0+(?=\d)/, '');
    const next = normalized || (props.allowEmpty ? '' : '0');
    props.onInput(next);
    e.currentTarget.value = formatThousands(next, props.allowEmpty);
  };

  return (
    <div class={`currency-input-wrap ${props.compact ? 'compact' : ''}`}>
      <span class={`currency-prefix ${props.large ? 'large' : ''}`} aria-hidden="true">
        Rp
      </span>
      <input
        id={props.id}
        type="text"
        inputMode="numeric"
        class={`form-control amount currency-field ${props.large ? 'large' : ''} ${props.compact ? 'compact' : ''} ${props.class || ''}`}
        value={formatThousands(props.value || '', props.allowEmpty)}
        onInput={handleInput}
        placeholder={props.placeholder ?? '0'}
        required={props.required}
        style={props.style}
      />
    </div>
  );
};

export default CurrencyInput;
