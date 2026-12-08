/** Multi-select (or single-select) chips used for sizes, seasons and preferences. */
export default function ChipGroup({ options, selected, onChange, multiple = true, renderLabel, ariaLabel, renderPrefix }) {
  const isSelected = (value) => (multiple ? selected.includes(value) : selected === value);
  const toggle = (value) => {
    if (multiple) {
      onChange(isSelected(value) ? selected.filter((v) => v !== value) : [...selected, value]);
    } else {
      onChange(isSelected(value) ? null : value);
    }
  };
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={ariaLabel}>
      {options.map((option) => {
        const value = typeof option === 'object' ? option.value : option;
        const label = typeof option === 'object' ? option.label : option;
        const active = isSelected(value);
        return (
          <button
            key={String(value)}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(value)}
            className={`chip ${active ? 'chip-active' : ''}`}
          >
            {renderPrefix?.(value)}
            {renderLabel ? renderLabel(label) : label}
          </button>
        );
      })}
    </div>
  );
}
