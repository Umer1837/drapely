import { useEffect, useState } from 'react';
import { swatchFor, titleCase } from '../utils/format.js';
import ChipGroup from './ChipGroup.jsx';

function Section({ title, children }) {
  return (
    <fieldset className="border-b border-line py-5 first:pt-0 last:border-b-0">
      <legend className="mb-3 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

/**
 * Catalogue filters (FR-17). Values of one type are OR-ed, types are AND-ed.
 * Every change updates the URL, which refreshes the grid without a reload (FR-20).
 */
export default function FilterSidebar({ options, filters, onChange, onClear, priceError }) {
  const [minPrice, setMinPrice] = useState(filters.minPrice);
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice);

  useEffect(() => setMinPrice(filters.minPrice), [filters.minPrice]);
  useEffect(() => setMaxPrice(filters.maxPrice), [filters.maxPrice]);

  // Apply typed prices after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (minPrice !== filters.minPrice || maxPrice !== filters.maxPrice) onChange({ minPrice, maxPrice });
    }, 500);
    return () => clearTimeout(timer);
  }, [minPrice, maxPrice, filters.minPrice, filters.maxPrice, onChange]);

  if (!options) {
    return (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-16" />
        ))}
      </div>
    );
  }

  const toggleList = (key, value) => {
    const list = filters[key];
    onChange({ [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] });
  };

  const categories = options.categories.filter((c) => !filters.gender || c.gender === filters.gender || c.gender === 'unisex');

  return (
    <div>
      <Section title="Offers">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-line accent-ink"
            checked={filters.sale}
            onChange={(event) => onChange({ sale: event.target.checked ? '1' : '' })}
          />
          On sale only
        </label>
      </Section>

      <Section title="Brand">
        <ul className="space-y-2">
          {options.brands.map((brand) => (
            <li key={brand.id}>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-line accent-ink"
                  checked={filters.brand.includes(brand.id)}
                  onChange={() => toggleList('brand', brand.id)}
                />
                {brand.name}
              </label>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Gender">
        <label htmlFor="filter-gender" className="sr-only">
          Gender
        </label>
        <select id="filter-gender" className="input" value={filters.gender} onChange={(e) => onChange({ gender: e.target.value, category: [] })}>
          <option value="">All genders</option>
          <option value="men">Men</option>
          <option value="women">Women</option>
          <option value="unisex">Unisex</option>
        </select>
      </Section>

      <Section title="Category">
        <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
          {categories.map((category) => (
            <li key={category.id}>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-line accent-ink"
                  checked={filters.category.includes(category.id)}
                  onChange={() => toggleList('category', category.id)}
                />
                {category.name}
                <span className="text-xs text-muted">{titleCase(category.gender)}</span>
              </label>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Size">
        <ChipGroup options={options.sizes} selected={filters.size} onChange={(size) => onChange({ size })} ariaLabel="Size" />
      </Section>

      <Section title="Price">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="filter-min" className="mb-1 block text-xs text-muted">
              Min Rs
            </label>
            <input
              id="filter-min"
              type="number"
              min="0"
              inputMode="numeric"
              placeholder={String(options.priceRange.min)}
              className={`input ${priceError ? 'input-error' : ''}`}
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              aria-invalid={Boolean(priceError)}
              aria-describedby={priceError ? 'price-error' : undefined}
            />
          </div>
          <div>
            <label htmlFor="filter-max" className="mb-1 block text-xs text-muted">
              Max Rs
            </label>
            <input
              id="filter-max"
              type="number"
              min="0"
              inputMode="numeric"
              placeholder={String(options.priceRange.max)}
              className={`input ${priceError ? 'input-error' : ''}`}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              aria-invalid={Boolean(priceError)}
              aria-describedby={priceError ? 'price-error' : undefined}
            />
          </div>
        </div>
        {priceError && (
          <p id="price-error" className="field-error" role="alert">
            {priceError}
          </p>
        )}
      </Section>

      <Section title="Colour">
        <ChipGroup
          options={options.colours.map((c) => ({ value: c, label: titleCase(c) }))}
          selected={filters.colour}
          onChange={(colour) => onChange({ colour })}
          ariaLabel="Colour"
          renderPrefix={(value) => <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: swatchFor(value) }} />}
        />
      </Section>

      <Section title="Season">
        <ChipGroup
          options={options.seasons.map((s) => ({ value: s, label: titleCase(s) }))}
          selected={filters.season}
          onChange={(season) => onChange({ season })}
          ariaLabel="Season"
        />
      </Section>

      <Section title="Occasion">
        <ChipGroup
          options={options.occasions.map((o) => ({ value: o, label: titleCase(o) }))}
          selected={filters.occasion}
          onChange={(occasion) => onChange({ occasion })}
          ariaLabel="Occasion"
        />
      </Section>

      <button type="button" onClick={onClear} className="btn-secondary mt-2 w-full">
        Clear filters
      </button>
    </div>
  );
}
