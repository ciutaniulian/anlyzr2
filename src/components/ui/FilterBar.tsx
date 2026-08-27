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
          style={{
            width: "100%",
            paddingLeft: "32px",
            paddingRight: "12px",
            paddingTop: "6px",
            paddingBottom: "6px",
            borderRadius: "6px",
            border: "1px solid var(--line)",
            background: "var(--surface)",
            color: "var(--foreground)",
            fontSize: "13px",
          }}
        />
      </div>
      <div className="chip-row" style={{ display: "flex", gap: "6px", overflowX: "auto" }}>
        {filterOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={activeFilter === opt.id ? "chip is-active" : "chip"}
            onClick={() => onFilterChange(opt.id)}
            style={{
              padding: "4px 10px",
              borderRadius: "14px",
              fontSize: "12px",
              border: "1px solid var(--line)",
              background: activeFilter === opt.id ? "var(--accent-subtle, rgba(255,255,255,0.1))" : "transparent",
              color: activeFilter === opt.id ? "var(--foreground)" : "var(--muted)",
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
