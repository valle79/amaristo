import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ClientesPage } from '@/features/clientes/ClientesPage';
import { InventarioPage } from '@/features/inventario/InventarioPage';
import { CotizadorPage } from '@/features/cotizador/CotizadorPage';

import { VentasPage } from '@/features/ventas/VentasPage';
import { ConfiguracionPage } from '@/features/configuracion/ConfiguracionPage';

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/clientes" element={<ClientesPage />} />
        <Route path="/inventario" element={<InventarioPage />} />
        <Route path="/cotizador" element={<CotizadorPage />} />

        <Route path="/ventas" element={<VentasPage />} />
        <Route path="/configuracion" element={<ConfiguracionPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
