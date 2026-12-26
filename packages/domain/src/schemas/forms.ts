import { z } from 'zod';

export const clientSchema = z.object({
  reasonName: z.string().min(1, 'La razón social es obligatoria'),
  tradeName: z.string().min(1, 'El nombre comercial es obligatorio'),
  documentType: z.enum(['DNI', 'RUC']),
  documentNumber: z.string().refine(
    (v) => (v.length === 8 && /^\d{8}$/.test(v)) || (v.length === 11 && /^\d{11}$/.test(v)),
    'DNI debe tener 8 dígitos y RUC 11 dígitos',
  ),
  type: z.enum(['Bodega', 'Minimarket', 'Licorería', 'Bar', 'Restaurante', 'Discoteca', 'Eventos']),
  contactName: z.string().min(1),
  phone: z.string().regex(/^9\d{8}$/, 'Teléfono peruano de 9 dígitos que inicia con 9'),
  district: z.string().min(1),
  seller: z.string().min(1),
  contactConsent: z.boolean(),
});

export type ClientFormInput = z.infer<typeof clientSchema>;

export const movementInputSchema = z.object({
  skuId: z.string().min(1),
  type: z.enum([
    'Apertura de inventario',
    'Entrada por compra',
    'Devolución de cliente',
    'Ajuste positivo',
    'Anulación de venta',
    'Venta',
    'Devolución a proveedor',
    'Ajuste negativo',
    'Merma',
  ]),
  quantity: z.number().int().positive('La cantidad debe ser mayor a cero'),
  unitCostCents: z.number().int().nonnegative(),
  reason: z.enum(['Apertura', 'Rotura', 'Vencimiento', 'Faltante', 'Defecto', 'Degustación', 'Compra', 'Conteo', 'Venta', 'Anulación']),
  document: z.string().min(1),
  note: z.string().optional(),
});
