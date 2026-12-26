import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/clientes');
});

test('formulario muestra tres secciones, obligatorios y consentimiento sin autorizar', async ({ page }) => {
  await page.getByRole('button', { name: '+ Nuevo cliente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Información del cliente')).toBeVisible();
  await expect(dialog.getByText('Información de contacto')).toBeVisible();
  await expect(dialog.getByText('Clasificación comercial')).toBeVisible();
  await expect(dialog.getByText('* Campos obligatorios')).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: /Autorizo contacto comercial/ })).not.toBeChecked();
  await expect(dialog.getByRole('button', { name: 'Guardar cliente' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  await expect(dialog.getByPlaceholder('Ej. 20123456789')).toBeVisible();
});

test('validación en tiempo real de DNI/RUC, formato telefónico y cliente duplicado', async ({ page }) => {
  await page.getByRole('button', { name: '+ Nuevo cliente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' });
  const doc = dialog.getByLabel(/Número de documento/);
  await dialog.getByLabel(/Tipo de documento/).selectOption('DNI');
  await expect(dialog.getByPlaceholder('Ej. 12345678')).toBeVisible();
  await doc.fill('123');
  await expect(dialog.getByText('DNI incompleto: 3 de 8 dígitos.')).toBeVisible();
  await doc.fill('12345678');
  await expect(dialog.getByText('DNI incompleto: 3 de 8 dígitos.')).toHaveCount(0);

  await dialog.getByLabel(/Tipo de documento/).selectOption('RUC');
  await expect(doc).toHaveValue('');
  await doc.fill('20100000000');
  await expect(dialog.getByText(/Ya existe un cliente con este RUC/)).toBeVisible();

  const phone = dialog.getByLabel(/Teléfono/);
  await phone.fill('987654321');
  await expect(phone).toHaveValue('987 654 321');
});

test('registro exitoso guarda el cliente y muestra confirmación', async ({ page }) => {
  await page.getByRole('button', { name: '+ Nuevo cliente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' });
  await dialog.getByLabel(/Razón social/).fill('Comercial Prueba S.A.C.');
  await dialog.getByLabel(/Nombre comercial/).fill('Bodega Prueba QA');
  await dialog.getByLabel(/Número de documento/).fill('20999999888');
  await dialog.getByLabel(/Persona de contacto/).fill('Ana Pérez');
  await dialog.getByLabel(/Teléfono/).fill('987654321');
  await dialog.getByLabel(/Distrito/).fill('Miraflores');
  await expect(dialog.getByRole('checkbox', { name: /Autorizo contacto comercial/ })).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Guardar cliente' }).click();
  await expect(page.getByText('Cliente registrado.')).toBeVisible();
  await page.getByLabel('Buscar clientes').fill('Bodega Prueba QA');
  await expect(page.getByText('Bodega Prueba QA')).toBeVisible();
});

test('protege cambios sin guardar al cerrar con ESC o Cancelar', async ({ page }) => {
  await page.getByRole('button', { name: '+ Nuevo cliente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' });
  await dialog.getByLabel(/Razón social/).fill('Cambio sin guardar');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog', { name: '¿Descartar los cambios?' })).toBeVisible();
  await page.getByRole('button', { name: 'Seguir editando' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('alertdialog', { name: '¿Descartar los cambios?' })).toBeVisible();
  await page.getByRole('button', { name: 'Descartar cambios' }).click();
  await expect(dialog).toHaveCount(0);
});

test('formulario en móvil no desborda y mantiene el footer visible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '+ Nuevo cliente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' });
  await expect(dialog).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  expect(overflow).toBe(false);
  await expect(dialog.getByRole('button', { name: 'Guardar cliente' })).toBeInViewport();
});

test('convertir cotización a venta no falla por objectStore', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/cotizador');
  const convertButton = page.getByRole('button', { name: 'Convertir a venta' }).first();
  await expect(convertButton).toBeVisible();
  await convertButton.click();
  await expect(page.getByText(/Venta generada desde/)).toBeVisible();
  expect(errors).toEqual([]);
});
