import { NavLink, Outlet } from 'react-router-dom';

const LINKS = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/brands', label: 'Brands and import' },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/categories', label: 'Categories' },
  { to: '/admin/size-charts', label: 'Size charts' },
];

/** Admin workspace shell (UI-09, UI-10). Only Administrators reach it. */
export default function AdminLayout() {
  return (
    <div className="page py-8">
      <p className="eyebrow">Admin workspace</p>
      <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:gap-8">
        <nav aria-label="Admin" className="lg:w-56 lg:shrink-0">
          <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {LINKS.map((link) => (
              <li key={link.to} className="shrink-0">
                <NavLink
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    `block rounded-xl px-4 py-2.5 text-sm font-medium ${isActive ? 'bg-ink text-canvas' : 'text-muted hover:bg-sand hover:text-ink'}`
                  }
                >
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
