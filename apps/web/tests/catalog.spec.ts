import { expect, test, type Locator } from '@playwright/test';

function field(locator: Locator, label: string): Locator {
  return locator.locator('label').filter({ hasText: label }).locator('input, select').first();
}

test('crear producto con existencia inicial genera apertura y auditoría sin editar stock manualmente', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/inventario');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();

  await page.getByRole('button', { name: '+ Nuevo producto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo producto' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('El stock nunca se modifica manualmente')).toBeVisible();

  await field(dialog, 'Nombre del producto *').fill('Producto E2E Apertura');
  await field(dialog, 'Categoría *').fill('Bebidas E2E');
  await field(dialog, 'Marca *').fill('Marca E2E');
  await field(dialog, 'Presentación *').fill('Botella 1 L');
  await dialog.getByLabel('Registrar existencia inicial (genera movimiento de apertura)').check();
  await field(dialog, 'Cantidad inicial *').fill('17');
  await field(dialog, 'Costo unitario (S/) *').fill('2.50');
  await field(dialog, 'Código de lote').fill('L-E2E-AP');

  await dialog.getByRole('button', { name: 'Crear producto' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('con 1 SKU')).toBeVisible();

  await page.getByLabel('Buscador global de inventario').fill('Producto E2E Apertura');
  await expect(page.getByRole('button', { name: /^Ficha$/ }).first()).toBeVisible();
  await page.getByRole('button', { name: /^Ficha$/ }).first().click();
  const detail = page.getByRole('dialog', { name: /^Ficha de producto · / });
  await expect(detail).toBeVisible();
  await expect(detail.getByRole('button', { name: /Movimientos \(1\)/ })).toBeVisible();
  await detail.getByRole('button', { name: /Movimientos \(1\)/ }).click();
  await expect(detail.getByText('Apertura de inventario')).toBeVisible();
  await expect(detail.getByText('17')).not.toHaveCount(0);
  await detail.getByRole('button', { name: /Historial de modificaciones \(\d+\)/ }).click();
  await expect(detail.getByText('Alta').first()).toBeVisible();
  await detail.getByRole('button', { name: 'Cerrar' }).first().click();
});

test('exportación CSV y PDF respetan permisos de costo', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/inventario');
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Exportar catálogo' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Registros a exportar: [1-9]/)).toBeVisible();

  await dialog.getByLabel('Formato de exportación').selectOption('csv');
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Descargar CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^catalogo-.*\.csv$/);
  await expect(page.getByText(/Se exportaron \d+ registro\(s\) en formato CSV/)).toBeVisible();

  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const dialog2 = page.getByRole('dialog', { name: 'Exportar catálogo' });
  await dialog2.getByLabel('Formato de exportación').selectOption('pdf');
  const pdfDownload = page.waitForEvent('download');
  await dialog2.getByRole('button', { name: 'Descargar PDF' }).click();
  expect((await pdfDownload).suggestedFilename()).toMatch(/\.pdf$/);

  await page.getByLabel('Seleccionar rol simulado').selectOption('Vendedor');
  await expect(page.getByText('Costo prom.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Exportar catálogo' }).getByText('Costo promedio')).toHaveCount(0);
});

test('importación valida encabezados, rechaza filas y permite descargar reporte', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/inventario');
  await page.getByRole('button', { name: 'Importar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Importar inventario' });
  await expect(dialog).toBeVisible();

  const csv = [
    'SKU,Producto,Marca,Categoría,Presentación,Unidades por empaque,Precio,Costo promedio,Stock mínimo,Stock óptimo,Código de barras,Estado',
    'AM-E2E-001,Producto Importado E2E,Marca E2E,Aguas,Botella 1 L,6,5.00,2.00,4,20,,Activo',
    'SKU-INVALIDO!,Producto Sin SKU,Marca E2E,Aguas,Botella 1 L,6,5.00,2.00,4,20,,Activo',
  ].join('\n');

  await dialog.getByLabel('Archivo de importación').setInputFiles({ name: 'importacion-e2e.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf-8') });
  await expect(dialog.getByRole('button', { name: /Válidos \(1\)/ })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Rechazados \(1\)/ })).toBeVisible();
  await dialog.getByRole('button', { name: /Rechazados \(1\)/ }).click();
  await expect(dialog.getByText('SKU inválido')).toBeVisible();
  await dialog.getByRole('button', { name: /Válidos \(1\)/ }).click();

  const report = page.waitForEvent('download');
  await dialog.getByRole('button', { name: /Descargar reporte/ }).click();
  expect((await report).suggestedFilename()).toMatch(/reporte.*\.xlsx$/);

  await dialog.getByRole('button', { name: /Importar \d+/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Importación de catálogo completada: \d+ registro/)).toBeVisible();
});

test('acción masiva no permite modificar stock actual', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/inventario');
  await expect(page.getByRole('checkbox', { name: /^Seleccionar (?!página)/ }).first()).toBeVisible();
  await page.getByLabel('Seleccionar página').check();
  await expect(page.getByRole('button', { name: 'Acción masiva…' })).toBeVisible();
  await page.getByRole('button', { name: 'Acción masiva…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Acción masiva' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/\d+ SKU seleccionado/)).toBeVisible();
  const options = await dialog.locator('select option').allTextContents();
  expect(options.join(' | ')).not.toContain('Stock');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
});
