import type { ReactNode } from "react";
import "./mobileNav.css";
export type MobileNavItem = {
  id: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  badge?: number;
};
export default function MobileNav({
  items,
  onSelect,
  label,
}: {
  items: MobileNavItem[];
  onSelect: (id: string) => void;
  label: string;
}) {
  return (
    <nav className="naz-mobile-nav" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={item.active ? "is-active" : ""}
          aria-current={item.active ? "page" : undefined}
          onClick={() => onSelect(item.id)}
        >
          <span className="naz-mobile-nav-icon">
            {item.icon}
            {!!item.badge && (
              <small aria-label={`${item.badge} مورد جدید`}>
                {item.badge > 99 ? "۹۹+" : item.badge.toLocaleString("fa-IR")}
              </small>
            )}
          </span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
