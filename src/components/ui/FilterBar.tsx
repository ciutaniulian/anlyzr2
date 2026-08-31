import { Search } from "lucide-react";

interface FilterBarProps<T extends string> {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeFilter: T;
  filterOptions: Array<{ id: T; label: string; count?: number }>;
  onFilterChange: (filter: T) => void;
  searchPlaceholder?: string;
}

export function FilterBar<T extends string>({
  searchQuery,
  onSearchChange,
  activeFilter,
  filterOptions,
  onFilterChange,
  searchPlaceholder = "Search...",
}: FilterBarProps<T>) {
  return (
    <div className="filter-bar" style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", marginBottom: "16px" }}>
      <div style={{ position: "relative", flex: "1 1 200px" }}>
        <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          style={{
            width: "100%",
            paddingLeft: "32px",
            paddingRight: "12px",
            paddingTop: "8px",
            paddingBottom: "8px",
            minHeight: "38px",
            borderRadius: "8px",
            border: "1px solid var(--line)",
            background: "var(--surface)",
            color: "var(--ink)",
            fontSize: "13px",
          }}
        />
      </div>
      <div className="chip-row" style={{ display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "2px", alignItems: "center" }}>
        {filterOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={activeFilter === opt.id ? "chip is-active" : "chip"}
            onClick={() => onFilterChange(opt.id)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "6px 12px",
              minHeight: "36px",
              borderRadius: "18px",
              fontSize: "12px",
              fontWeight: activeFilter === opt.id ? 600 : 500,
              border: "1px solid var(--line)",
              background: activeFilter === opt.id ? "var(--accent-soft)" : "transparent",
              color: activeFilter === opt.id ? "var(--accent)" : "var(--muted)",
              cursor: "pointer",
            }}
          >
            {opt.label} {opt.count !== undefined && <small style={{ marginLeft: "4px", opacity: 0.7 }}>({opt.count})</small>}
          </button>
        ))}
      </div>
    </div>
  );
}
