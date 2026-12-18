"use client";

import type { InputHTMLAttributes } from "react";

import { forwardRef } from "react";
import { Search } from "lucide-react";

import { StudioDialogClose } from "./studio-dialog";

export const SearchField = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { onClear: () => void }
>(function SearchField({ onClear, ...props }, ref) {
  return (
    <div className="studio-search-field">
      <Search aria-hidden="true" size={24} strokeWidth={1.6} />
      <input ref={ref} {...props} />
      {props.value && (
        <button
          aria-label="Clear search"
          className="search-clear"
          onClick={onClear}
        >
          Clear
        </button>
      )}
      <StudioDialogClose label="Close search" />
    </div>
  );
});
