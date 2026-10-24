import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
  icon?: ReactNode;
  badge?: string;
  badgeColor?: string;
  description?: string;
}

export interface DropdownSelectProps {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  size?: "sm" | "md" | "lg";
  variant?: "pill" | "default" | "ghost" | "card";
  searchable?: boolean;
  searchPlaceholder?: string;
  footerAction?: {
    label: string;
    icon?: ReactNode;
    onClick: () => void;
  };
  ariaLabel?: string;
  disabled?: boolean;
}

export function DropdownSelect({
  options,
  value,
  onChange,
  placeholder = "Select an option",
  className = "",
  style,
  size = "md",
  variant = "pill",
  searchable,
  searchPlaceholder = "Filter options...",
  footerAction,
  ariaLabel = "Dropdown selector",
  disabled = false,
}: DropdownSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [focusedIndex, setFocusedIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === value);
  const isSearchable = searchable ?? options.length >= 7;

  const filteredOptions = searchQuery.trim()
    ? options.filter((opt) => {
        const query = searchQuery.toLowerCase();
        return (
          opt.label.toLowerCase().includes(query) ||
          (opt.description && opt.description.toLowerCase().includes(query)) ||
          (opt.badge && opt.badge.toLowerCase().includes(query))
        );
      })
    : options;

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery("");
      setFocusedIndex(-1);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      if (isSearchable) searchInputRef.current?.focus();
      else document.getElementById(listboxId)?.focus();
    }
  }, [isOpen, isSearchable, listboxId]);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isOpen]);

  // Keyboard navigation
  function handleKeyDown(event: React.KeyboardEvent) {
    if (disabled) return;

    if (event.key === "Escape") {
      setIsOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (!isOpen) {
      if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setIsOpen(true);
        const idx = options.findIndex((opt) => opt.value === value);
        setFocusedIndex(idx >= 0 ? idx : 0);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setFocusedIndex((prev) => (prev < filteredOptions.length - 1 ? prev + 1 : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setFocusedIndex((prev) => (prev > 0 ? prev - 1 : filteredOptions.length - 1));
    } else if (event.key === "Enter" || (event.key === " " && event.currentTarget === document.getElementById(listboxId))) {
      event.preventDefault();
      if (focusedIndex >= 0 && focusedIndex < filteredOptions.length) {
        onChange(filteredOptions[focusedIndex].value);
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    } else if (event.key === "Tab" && !footerAction) {
      setIsOpen(false);
    }
  }

  const activeOptionId = focusedIndex >= 0 && focusedIndex < filteredOptions.length
    ? `${listboxId}-option-${focusedIndex}`
    : undefined;

  useEffect(() => {
    if (isOpen && activeOptionId) {
      document.getElementById(activeOptionId)?.scrollIntoView?.({ block: "nearest" });
    }
  }, [activeOptionId, isOpen, searchQuery]);

  // Sizing styles
  const isSmall = size === "sm";
  const isLarge = size === "lg";
  const paddingStyle = isSmall
    ? "5px 10px 5px 12px"
    : isLarge
    ? "9px 16px 9px 14px"
    : "7px 12px 7px 14px";
  const minHeightStyle = isSmall ? "32px" : isLarge ? "42px" : "38px";
  const fontSizeStyle = isSmall ? "12px" : isLarge ? "14px" : "13.5px";

  const borderRadiusStyle =
    variant === "pill"
      ? "980px"
      : variant === "ghost"
      ? "8px"
      : variant === "card"
      ? "12px"
      : "9px";

  const backgroundStyle =
    variant === "ghost"
      ? "transparent"
      : variant === "card"
      ? "var(--surface, rgba(255, 255, 255, 0.85))"
      : "var(--surface-solid, #ffffff)";

  const borderStyle =
    variant === "ghost"
      ? "1px solid transparent"
      : "1px solid var(--line, rgba(0, 0, 0, 0.1))";

  return (
    <div
      ref={containerRef}
      className={`dropdown-select-container ${className}`}
      style={{
        position: "relative",
        display: "inline-block",
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        userSelect: "none",
        ...style,
      }}
    >
      {/* Standard native select element for form integration and accessibility */}
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        tabIndex={-1}
        aria-hidden={isOpen ? "true" : undefined}
        style={{
          position: "absolute",
          width: "1px",
          height: "1px",
          padding: 0,
          margin: "-1px",
          overflow: "hidden",
          clip: "rect(0, 0, 0, 0)",
          whiteSpace: "nowrap",
          border: 0,
          opacity: 0,
          pointerEvents: "none",
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* Standard datalist element for searchable completion */}
      <datalist id={`${listboxId}-datalist`}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.label} />
        ))}
      </datalist>

      {/* Visual Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onKeyDown={handleKeyDown}
        onClick={() => {
          if (disabled) return;
          setIsOpen(!isOpen);
          const index = options.findIndex((opt) => opt.value === value);
          setFocusedIndex(index >= 0 ? index : 0);
        }}
        className="dropdown-select-trigger"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          minHeight: minHeightStyle,
          boxSizing: "border-box",
          padding: paddingStyle,
          fontSize: fontSizeStyle,
          fontWeight: 500,
          color: "var(--ink, #1d1d1f)",
          background: backgroundStyle,
          backdropFilter: "blur(16px) saturate(180%)",
          WebkitBackdropFilter: "blur(16px) saturate(180%)",
          border: borderStyle,
          borderRadius: borderRadiusStyle,
          boxShadow: isOpen
            ? "0 0 0 3.5px var(--accent-soft, rgba(0, 113, 227, 0.16)), 0 2px 8px rgba(0,0,0,0.06)"
            : "0 1px 2px rgba(0, 0, 0, 0.03)",
          cursor: disabled ? "not-allowed" : "pointer",
          transition: "all 0.16s cubic-bezier(0.16, 1, 0.3, 1)",
          outline: "none",
          textAlign: "left",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0, flex: 1, overflow: "hidden" }}>
          {selectedOption?.icon && (
            <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
              {selectedOption.icon}
            </span>
          )}
          <span
            style={{
              display: "block",
              minWidth: 0,
              flex: 1,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              lineHeight: 1.3,
            }}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span
              style={{
                fontSize: "10.5px",
                fontWeight: 600,
                padding: "1px 6px",
                borderRadius: "980px",
                background: selectedOption.badgeColor ? `${selectedOption.badgeColor}18` : "var(--accent-soft, rgba(0, 113, 227, 0.08))",
                color: selectedOption.badgeColor || "var(--accent, #0071e3)",
                border: `1px solid ${selectedOption.badgeColor ? `${selectedOption.badgeColor}33` : "transparent"}`,
                flexShrink: 0,
              }}
            >
              {selectedOption.badge}
            </span>
          )}
        </div>

        <ChevronDown
          size={14}
          style={{
            color: "var(--muted, #86868b)",
            flexShrink: 0,
            transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        />
      </button>

      {/* Popover Menu positioned via standard CSS */}
      {isOpen && (
        <div
          ref={menuRef}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
          }}
          className="dropdown-select-menu"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            width: "max-content",
            minWidth: "100%",
            maxWidth: "min(360px, calc(100vw - 20px))",
            boxSizing: "border-box",
            maxHeight: "320px",
            display: "flex",
            flexDirection: "column",
            background: "rgba(255, 255, 255, 0.94)",
            backdropFilter: "blur(32px) saturate(200%)",
            WebkitBackdropFilter: "blur(32px) saturate(200%)",
            border: "1px solid rgba(0, 0, 0, 0.1)",
            borderRadius: "14px",
            boxShadow: "0 14px 40px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.04), inset 0 1px 1px rgba(255, 255, 255, 0.95)",
            padding: "6px",
            zIndex: 1000,
            animation: "dropdownFadeIn 0.18s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          {/* Search Input with standard datalist support */}
          {isSearchable && (
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                padding: "4px 8px 8px 8px",
                borderBottom: "1px solid var(--line, rgba(0, 0, 0, 0.08))",
                marginBottom: "4px",
              }}
            >
              <Search size={13} style={{ color: "var(--muted)", marginRight: "8px", flexShrink: 0 }} />
              <input
                ref={searchInputRef}
                type="text"
                list={`${listboxId}-datalist`}
                role="combobox"
                aria-expanded={isOpen}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={activeOptionId}
                value={searchQuery}
                onKeyDown={handleKeyDown}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setFocusedIndex(0);
                }}
                placeholder={searchPlaceholder}
                aria-label="Filter options"
                style={{
                  width: "100%",
                  border: "none",
                  background: "transparent",
                  outline: "none",
                  fontSize: "12.5px",
                  color: "var(--ink)",
                  padding: "4px 0",
                  minHeight: "auto",
                  boxShadow: "none",
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setFocusedIndex(0);
                    searchInputRef.current?.focus();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" || event.key === "Tab") handleKeyDown(event);
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    cursor: "pointer",
                    color: "var(--muted)",
                    display: "flex",
                    alignItems: "center",
                  }}
                  aria-label="Clear filter"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}

          {/* Options List */}
          <div
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            aria-activedescendant={isSearchable ? undefined : activeOptionId}
            tabIndex={!isSearchable && footerAction ? 0 : -1}
            onKeyDown={handleKeyDown}
            style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: "2px" }}
          >
            {filteredOptions.length === 0 ? (
              <div style={{ padding: "12px 14px", fontSize: "12px", color: "var(--muted)", textAlign: "center" }}>
                No matching options
              </div>
            ) : (
              filteredOptions.map((opt, index) => {
                const isSelected = opt.value === value;
                const isFocused = index === focusedIndex;

                return (
                  <div
                    key={opt.value}
                    role="option"
                    id={`${listboxId}-option-${index}`}
                    tabIndex={-1}
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }}
                    onMouseEnter={() => setFocusedIndex(index)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      padding: "7px 10px",
                      borderRadius: "8px",
                      fontSize: fontSizeStyle,
                      fontWeight: isSelected ? 600 : 400,
                      color: isSelected ? "var(--accent, #0071e3)" : "var(--ink, #1d1d1f)",
                      background: isSelected
                        ? "rgba(0, 113, 227, 0.08)"
                        : isFocused
                        ? "rgba(0, 0, 0, 0.04)"
                        : "transparent",
                      cursor: "pointer",
                      transition: "background-color 0.12s ease",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0, flex: 1 }}>
                      {opt.icon && (
                        <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
                          {opt.icon}
                        </span>
                      )}
                      <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {opt.label}
                        </span>
                        {opt.description && (
                          <span style={{ fontSize: "11px", color: "var(--muted, #86868b)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {opt.description}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                      {opt.badge && (
                        <span
                          style={{
                            fontSize: "10px",
                            fontWeight: 600,
                            padding: "1px 6px",
                            borderRadius: "980px",
                            background: opt.badgeColor ? `${opt.badgeColor}18` : "rgba(0, 113, 227, 0.08)",
                            color: opt.badgeColor || "var(--accent, #0071e3)",
                            border: `1px solid ${opt.badgeColor ? `${opt.badgeColor}33` : "transparent"}`,
                          }}
                        >
                          {opt.badge}
                        </span>
                      )}
                      {isSelected && <Check size={14} color="var(--accent, #0071e3)" />}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {footerAction && (
            <>
              <div style={{ height: "1px", background: "var(--line, rgba(0, 0, 0, 0.08))", margin: "4px 0" }} />
              <button
                type="button"
                onKeyDown={(event) => {
                  if (event.key === "Escape" || event.key === "Tab") handleKeyDown(event);
                }}
                onClick={() => {
                  setIsOpen(false);
                  footerAction.onClick();
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "7px 10px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "var(--accent, #0071e3)",
                  cursor: "pointer",
                  transition: "background-color 0.12s ease",
                  border: "none",
                  background: "transparent",
                  textAlign: "left",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "rgba(0, 113, 227, 0.06)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "transparent";
                }}
              >
                {footerAction.icon}
                <span>{footerAction.label}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
