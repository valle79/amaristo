import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ClientesPage } from '@/features/clientes/ClientesPage';
import { InventarioPage } from '@/features/inventario/InventarioPage';
import { CotizadorPage } from '@/features/cotizador/CotizadorPage';
import { VentasPage } from '@/features/ventas/VentasPage';
import { ConfiguracionPage } from '@/features/configuracion/ConfiguracionPage';
import { UsuariosPage } from '@/features/usuarios/UsuariosPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/inventario" element={<InventarioPage />} />

          <Route element={<ProtectedRoute allowedRoles={['Administrador', 'Vendedor']} />}>
            <Route path="/clientes" element={<ClientesPage />} />
            <Route path="/cotizador" element={<CotizadorPage />} />
            <Route path="/ventas" element={<VentasPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['Administrador']} />}>
            <Route path="/usuarios" element={<UsuariosPage />} />
            <Route path="/configuracion" element={<ConfiguracionPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
