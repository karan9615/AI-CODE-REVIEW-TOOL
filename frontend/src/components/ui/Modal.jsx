import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

/** Native dialog: focus trap, Escape and focus return come with it. */
export function Modal({ isOpen, onClose, title, children }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (isOpen && !ref.current.open) ref.current.showModal();
    if (!isOpen && ref.current.open) ref.current.close();
  }, [isOpen]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="w-[calc(100%-2rem)] max-w-xl rounded-2xl border border-line bg-panel p-0 text-ink shadow-float backdrop:bg-[#0D0F1C]/60"
    >
      {isOpen && (
        <div className="p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => ref.current.close()}
              className="-m-1.5 rounded-lg p-1.5 text-muted hover:bg-sunken hover:text-ink"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
