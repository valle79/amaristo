import type { LucideIcon } from 'lucide-react';
import {
  Boxes,
  FileText,
  LayoutDashboard,
  ReceiptText,
  Settings,
  Users,
} from 'lucide-react';
import { ROLE_PERMISSIONS, type Role } from '@amaristo/domain';

type Permissions = (typeof ROLE_PERMISSIONS)[Role];

export interface NavigationItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  visibleIf: (permissions: Permissions) => boolean;
}

export interface NavigationSection {
  title: string;
  items: NavigationItem[];
}

export const NAVIGATION: readonly NavigationSection[] = [
  {
    title: 'Resumen',
    items: [
      {
        to: '/',
        label: 'Parte del día',
        icon: LayoutDashboard,
        end: true,
        visibleIf: () => true,
      },
    ],
  },
  {
    title: 'Comercial',
    items: [
      {
        to: '/clientes',
        label: 'Clientes',
        icon: Users,
        visibleIf: (p) => p.manageClientsAndQuote,
      },
      {
        to: '/cotizador',
        label: 'Cotizador',
        icon: FileText,
        visibleIf: (p) => p.manageClientsAndQuote,
      },
      {
        to: '/ventas',
        label: 'Ventas',
        icon: ReceiptText,
        visibleIf: (p) => p.manageClientsAndQuote,
      },
    ],
  },
  {
    title: 'Operación',
    items: [
      {
        to: '/inventario',
        label: 'Inventario',
        icon: Boxes,
        visibleIf: (p) => p.registerEntriesAndMermas || p.viewCosts !== 'none',
      },
    ],
  },
  {
    title: 'Sistema',
    items: [
      {
        to: '/configuracion',
        label: 'Configuración',
        icon: Settings,
        visibleIf: (p) => p.changeSettings,
      },
    ],
  },
];

export function getNavigationForRole(role: Role): NavigationSection[] {
  const permissions = ROLE_PERMISSIONS[role];
  return NAVIGATION.map((section) => ({
    title: section.title,
    items: section.items.filter((item) => item.visibleIf(permissions)),
  })).filter((section) => section.items.length > 0);
}

export function getRouteMeta(pathname: string): { title: string; crumb: string } {
  for (const section of NAVIGATION) {
    for (const item of section.items) {
      if (item.end ? pathname === item.to : pathname.startsWith(item.to)) {
        return { title: item.label, crumb: section.title };
      }
    }
  }
  return { title: 'Parte del día', crumb: 'Resumen' };
}
