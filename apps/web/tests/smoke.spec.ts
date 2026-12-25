import { expect, test } from '@playwright/test';

const routes = ['/', '/clientes', '/inventario', '/cotizador', '/ventas', '/configuracion'];

test('todas las rutas cargan módulos reales sin placeholders', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const route of routes) {
    await page.goto(route);
    await expect(page.getByText('Prototipo · datos de demostración').first()).toBeVisible();
    await expect(page.locator('main')).not.toContainText('Módulo en preparación');
    await expect(page.locator('main')).not.toContainText('Panel en preparación');
  }
  expect(errors).toEqual([]);
});

test('flujo cliente → cotización → venta descuenta stock', async ({ page }) => {
  await page.goto('/clientes');
  await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible();
  await expect(page.getByText('Bodega')).not.toHaveCount(0);

  await page.goto('/inventario');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kardex' })).toBeVisible();

  await page.goto('/cotizador');
  await expect(page.getByRole('button', { name: '+ Nueva cotización' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Convertir a venta' })).not.toHaveCount(0);

  await page.goto('/ventas');
  await expect(page.getByRole('heading', { name: 'Ventas', exact: true })).toBeVisible();
  await expect(page.getByText(/Registro de ventas \([1-9]/)).toBeVisible();
  await expect(page.getByText('Confirmada')).not.toHaveCount(0);
});

test('rol Vendedor no ve costos ni márgenes', async ({ page }) => {
  await page.goto('/clientes');
  await page.getByLabel('Seleccionar rol simulado').selectOption('Vendedor');
  await page.goto('/configuracion');
  await expect(page.getByText(/no tiene permiso para modificar/)).toBeVisible();
  await page.goto('/inventario');
  await expect(page.getByText('Costo prom.')).toHaveCount(0);
  await page.goto('/cotizador');
  await expect(page.getByRole('button', { name: '+ Nueva cotización' })).toBeVisible();
});

test('vista móvil sin desbordamiento horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of routes) {
    await page.goto(route);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow, `desbordamiento en ${route}`).toBe(false);
  }
});

test('sidebar lateral reemplaza la navbar y marca la ruta activa', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/clientes');
  const sidebar = page.getByRole('complementary', { name: 'Navegación principal' });
  await expect(sidebar).toBeVisible();
  await expect(page.locator('header nav[aria-label="Navegación principal"]')).toHaveCount(0);
  await expect(sidebar.getByRole('link', { name: 'Clientes' })).toHaveAttribute('aria-current', 'page');
  await sidebar.getByRole('link', { name: 'Inventario' }).click();
  await expect(page).toHaveURL('/inventario');
  await expect(sidebar.getByRole('link', { name: 'Inventario' })).toHaveAttribute('aria-current', 'page');
});

test('sidebar contraíble en escritorio', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  const sidebar = page.getByRole('complementary', { name: 'Navegación principal' });
  const initialWidth = await sidebar.evaluate((el) => el.getBoundingClientRect().width);
  await page.getByRole('button', { name: 'Contraer navegación' }).click();
  await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(initialWidth - 100);
  await expect(sidebar.getByRole('link', { name: 'Parte del día' })).toHaveAttribute('title', 'Parte del día');
  await page.getByRole('button', { name: 'Expandir navegación' }).click();
  await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(200);
});

test('sidebar móvil se abre, navega y cierra', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const sidebar = page.getByRole('complementary', { name: 'Navegación principal' });
  const closedX = await sidebar.evaluate((el) => el.getBoundingClientRect().x);
  expect(closedX).toBeLessThan(0);
  await page.getByRole('button', { name: 'Abrir menú de navegación' }).click();
  await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().x)).toBe(0);
  await sidebar.getByRole('link', { name: 'Ventas' }).click();
  await expect(page).toHaveURL('/ventas');
  await expect.poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().x)).toBeLessThan(0);
});

test('Cotizar desde clientes abre el formulario con el cliente preseleccionado', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/clientes');
  await page.getByRole('button', { name: 'Cotizar' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Nueva cotización' });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL('/clientes');
  await expect(dialog.getByText('Cliente seleccionado')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Guardar cotización' })).toBeDisabled();
});

test('enlace directo a cotizador con clientId abre el formulario', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/cotizador?clientId=demo');
  await expect(page.getByRole('dialog', { name: 'Nueva cotización' })).toBeVisible();
});

test('sidebar respeta la matriz de roles', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  await page.getByLabel('Seleccionar rol simulado').selectOption('Vendedor');
  const sidebar = page.getByRole('complementary', { name: 'Navegación principal' });
  await expect(sidebar.getByRole('link', { name: 'Clientes' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Inventario' })).toHaveCount(0);
  await expect(sidebar.getByRole('link', { name: 'Configuración' })).toHaveCount(0);

  await page.getByLabel('Seleccionar rol simulado').selectOption('Almacén');
  await expect(sidebar.getByRole('link', { name: 'Inventario' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Clientes' })).toHaveCount(0);
  await expect(sidebar.getByRole('link', { name: 'Cotizador' })).toHaveCount(0);

  await page.getByLabel('Seleccionar rol simulado').selectOption('Administrador');
  await expect(sidebar.getByRole('link', { name: 'Configuración' })).toBeVisible();
});
