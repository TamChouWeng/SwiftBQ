import React, { useState } from 'react';
import { ArrowUpDown, ArrowUp, ArrowDown, Trash2, Plus } from 'lucide-react';

// Multi-level sort shared by Master List and the BQ Builder catalog.
export type SortLevel = { column: string; direction: 'asc' | 'desc' };

// ponytail: multi-column sorting up to 3 levels, stable search priority
export function sortByLevels<T>(items: T[], levels: SortLevel[]): T[] {
  return [...items].sort((a, b) => {
    for (const criterion of levels) {
      const aValue = (a as any)[criterion.column];
      const bValue = (b as any)[criterion.column];

      let comparison = 0;
      if (typeof aValue === 'string' && typeof bValue === 'string') {
        comparison = aValue.localeCompare(bValue);
      } else if (typeof aValue === 'number' && typeof bValue === 'number') {
        comparison = aValue - bValue;
      }

      if (comparison !== 0) {
        return criterion.direction === 'asc' ? comparison : -comparison;
      }
    }
    return 0;
  });
}

const SORT_KEYS: { key: string; label: string }[] = [
  { key: 'category', label: 'Category' },
  { key: 'itemName', label: 'Item' },
  { key: 'rexScFob', label: 'REX SC (FOB)' },
];

const SortLevelsButton: React.FC<{ sortConfig: SortLevel[]; setSortConfig: (next: SortLevel[]) => void }> = ({ sortConfig, setSortConfig }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={`w-10 h-10 flex items-center justify-center rounded-lg border transition-colors ${open
          ? 'bg-primary-50 border-primary-500 text-primary-600 dark:bg-primary-900/20 dark:border-primary-400 dark:text-primary-400'
          : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        title="Sort Data"
      >
        <ArrowUpDown size={20} />
      </button>

      {/* Sort Dropdown */}
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-72 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-gray-100 dark:border-slate-600 z-20 p-4 flex flex-col gap-3 animate-fade-in">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Sort Levels</div>
            <div className="flex flex-col gap-2">
              {sortConfig.map((item, index) => (
                <div key={index} className="flex items-center gap-2">
                  <select
                    value={item.column}
                    onChange={(e) => {
                      const next = [...sortConfig];
                      next[index] = { ...next[index], column: e.target.value };
                      setSortConfig(next);
                    }}
                    className="flex-1 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg px-2 py-1.5 text-xs focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white cursor-pointer"
                  >
                    {SORT_KEYS.map(({ key, label }) => (
                      <option key={key} value={key} disabled={sortConfig.some((s, idx) => idx !== index && s.column === key)}>{label}</option>
                    ))}
                  </select>

                  {/* Direction Toggle */}
                  <button
                    onClick={() => {
                      const next = [...sortConfig];
                      next[index] = { ...next[index], direction: next[index].direction === 'asc' ? 'desc' : 'asc' };
                      setSortConfig(next);
                    }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors shrink-0"
                    title={item.direction === 'asc' ? 'Sort Ascending' : 'Sort Descending'}
                  >
                    {item.direction === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                  </button>

                  {/* Delete Button */}
                  {sortConfig.length > 1 && (
                    <button
                      onClick={() => setSortConfig(sortConfig.filter((_, i) => i !== index))}
                      className="w-8 h-8 flex items-center justify-center rounded-lg border border-transparent hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-400 hover:text-red-500 transition-colors shrink-0"
                      title="Remove sort level"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}

              {/* Add Sort Level Button */}
              {sortConfig.length < SORT_KEYS.length && (
                <button
                  onClick={() => {
                    const unused = SORT_KEYS.find(k => !sortConfig.some(s => s.column === k.key));
                    if (unused) {
                      setSortConfig([...sortConfig, { column: unused.key, direction: 'asc' }]);
                    }
                  }}
                  className="mt-1 py-1.5 border border-dashed border-gray-300 dark:border-slate-600 rounded-lg text-xs text-primary-500 hover:bg-primary-50/50 dark:hover:bg-primary-950/20 font-medium transition-all text-center w-full flex items-center justify-center gap-1"
                >
                  <Plus size={12} /> Add Sort Level
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default SortLevelsButton;
