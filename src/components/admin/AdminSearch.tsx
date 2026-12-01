export function AdminSearch({
  action,
  defaultValue,
  placeholder,
  preserve,
}: {
  action: string;
  defaultValue?: string;
  placeholder: string;
  preserve?: Record<string, string>;
}) {
  const kept = Object.entries(preserve || {}).filter(([, value]) => value);
  const clear = new URLSearchParams();
  for (const [name, value] of kept) clear.set(name, value);
  const clearHref = clear.size ? `${action}?${clear}` : action;

  return (
    <form action={action} className="desk-search">
      {kept.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <button type="submit" className="desk-filter">
        Buscar
      </button>
      {defaultValue ? (
        <a href={clearHref} className="desk-filter">
          Limpar
        </a>
      ) : null}
    </form>
  );
}

const statuses = [
  { id: "", label: "Todas" },
  { id: "PUBLISHED", label: "Publicadas" },
  { id: "PENDING", label: "Na fila" },
  { id: "DRAFT", label: "Rascunhos" },
] as const;

export function StatusFilters({
  base,
  current,
  q,
}: {
  base: string;
  current: string;
  q: string;
}) {
  return (
    <div className="desk-filters">
      {statuses.map((status) => {
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        if (status.id) params.set("status", status.id);
        const href = params.size ? `${base}?${params}` : base;
        const active = current === status.id;
        return (
          <a
            key={status.id || "all"}
            href={href}
            className={active ? "desk-filter is-active" : "desk-filter"}
            aria-current={active ? "page" : undefined}
          >
            {status.label}
          </a>
        );
      })}
    </div>
  );
}
