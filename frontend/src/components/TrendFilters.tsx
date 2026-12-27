'use client';

import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import {
  setSource,
  setSearchKeyword,
  setLanguage,
  setSortBy,
  toggleSortDir,
} from '@/store/uiSlice';
import { SourceType } from '@/types/trend';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, Search } from 'lucide-react';

interface TrendFiltersProps {
  includeArchived: boolean;
  onToggleArchived: (value: boolean) => void;
}

const LANGUAGES = ['Python', 'TypeScript', 'Go', 'Java', 'C++', 'Rust'];

export const TrendFilters: React.FC<TrendFiltersProps> = ({
  includeArchived,
  onToggleArchived,
}) => {
  const dispatch = useDispatch();
  const { selectedSource, searchKeyword, selectedLanguage, sortBy, sortDir } = useSelector(
    (state: RootState) => state.ui
  );

  const sources: { label: string; value: SourceType | 'ALL' }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'GitHub', value: 'GITHUB' },
    { label: 'Hugging Face', value: 'HUGGING_FACE' },
  ];

  return (
    <aside className="w-full shrink-0 border-b border-[#DFE8EF] bg-white p-5 lg:w-[216px] lg:border-b-0 lg:border-r">
      <div className="space-y-6">
        {/* Mobile search */}
        <div className="relative md:hidden">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526575]" />
          <Input
            type="search"
            placeholder="Search repos, models, topics"
            value={searchKeyword}
            onChange={(e) => dispatch(setSearchKeyword(e.target.value))}
            className="pl-9"
          />
        </div>

        {/* Source */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#526575]">Source</span>
          <div className="flex flex-row gap-1 lg:flex-col">
            {sources.map((src) => {
              const isActive = selectedSource === src.value;
              return (
                <button
                  key={src.value}
                  type="button"
                  onClick={() => dispatch(setSource(src.value))}
                  className={`rounded-lg px-3 py-1.5 text-left text-[13px] transition-colors ${
                    isActive
                      ? 'bg-[#EAF4FC] font-semibold text-[#1457D9]'
                      : 'font-medium text-[#10202E] hover:bg-[#EAF4FC]/50'
                  }`}
                >
                  {src.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Language */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#526575]">Language</span>
            {selectedLanguage && (
              <button
                type="button"
                onClick={() => dispatch(setLanguage(''))}
                className="text-xs font-medium text-[#1457D9] hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {LANGUAGES.map((lang) => {
              const checked = selectedLanguage === lang;
              return (
                <label
                  key={lang}
                  className="flex cursor-pointer items-center gap-2 text-[13px] text-[#10202E]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => dispatch(setLanguage(checked ? '' : lang))}
                    className="h-4 w-4 rounded border-[#DFE8EF] accent-[#1457D9]"
                  />
                  <span>{lang}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Sort */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#526575]">Sort</span>
          <div className="flex items-center gap-1.5">
            <select
              value={sortBy}
              onChange={(e) => dispatch(setSortBy(e.target.value))}
              className="h-9 w-full rounded-lg border border-[#DFE8EF] bg-white px-2.5 text-[13px] font-medium text-[#10202E] focus:border-[#1457D9] focus:outline-none"
            >
              <option value="score">Momentum</option>
              <option value="stars">Stars</option>
              <option value="created">Newest</option>
              <option value="title">Name</option>
            </select>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => dispatch(toggleSortDir())}
              title={`Sort ${sortDir === 'desc' ? 'descending' : 'ascending'}`}
              className="shrink-0"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Include archived */}
        <div className="border-t border-[#DFE8EF] pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px] font-medium text-[#526575]">
            <span>Include archived</span>
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => onToggleArchived(e.target.checked)}
              className="h-4 w-4 rounded border-[#DFE8EF] accent-[#1457D9]"
            />
          </label>
        </div>
      </div>
    </aside>
  );
};
