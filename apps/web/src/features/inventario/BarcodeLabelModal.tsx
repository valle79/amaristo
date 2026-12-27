import { useState } from 'react';
import {
  buildBarcodeSvg,
  downloadBarcodeLabels,
  printBarcodeLabels,
  type BarcodeLabelItem,
} from '@/data/barcodeLabels';
import { Button, Modal } from '@/ui/Kit';
import styles from './Inventario.module.css';

export function BarcodeLabelModal({ items, onClose, onDone }: {
  items: BarcodeLabelItem[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [error, setError] = useState('');
  const printable = items.filter((i) => Boolean(i.barcode));

  const handlePrint = () => {
    setError('');
    if (!printBarcodeLabels(printable)) {
      setError('El navegador bloqueó la ventana de impresión. Descargue el archivo SVG e imprímalo.');
    }
  };

  const handleDownload = () => {
    setError('');
    downloadBarcodeLabels(printable);
    onDone(`Se descargaron ${printable.length} etiqueta(s) en formato SVG.`);
  };

  return (
    <Modal
      title="Etiquetas de código de barras"
      description="Código único generado y almacenado en el catálogo. Descargue en SVG o imprima las etiquetas."
      onClose={onClose}
      wide
    >
      <div className={styles.root}>
        {error && <div className={`${styles.notice} ${styles.noticeError}`} role="alert">{error}</div>}
        <div className={styles.barcodePreviewGrid}>
          {items.map((item) => (
            <div key={`${item.skuCode}_${item.barcode}`} className={styles.barcodePreviewCard}>
              <strong>{item.name}</strong>
              <span className={styles.code}>{item.skuCode}{item.detail ? ` · ${item.detail}` : ''}</span>
              {item.barcode ? (
                <div
                  className={styles.barcodeSvg}
                  dangerouslySetInnerHTML={{ __html: buildBarcodeSvg(item.barcode) }}
                />
              ) : (
                <span className={styles.muted}>Sin código de barras registrado</span>
              )}
            </div>
          ))}
        </div>
        {printable.length < items.length && (
          <div className={`${styles.notice} ${styles.noticeWarn}`}>
            {items.length - printable.length} etiqueta(s) no tienen código de barras y se omitirán.
          </div>
        )}
        <div className={styles.footerBar}>
          <Button type="button" variant="secondary" onClick={onClose}>Cerrar</Button>
          <button type="button" className={styles.btnSecondary} disabled={printable.length === 0} onClick={handlePrint}>
            Imprimir etiquetas
          </button>
          <button type="button" className={styles.btnPrimary} disabled={printable.length === 0} onClick={handleDownload}>
            Descargar SVG
          </button>
        </div>
      </div>
    </Modal>
  );
}
