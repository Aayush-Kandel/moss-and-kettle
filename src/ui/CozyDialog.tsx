import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface CozyDialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  lightDismiss?: boolean;
}

export function CozyDialog({
  open,
  title,
  onClose,
  children,
  lightDismiss = true,
}: CozyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    const handleClose = () => {
      dlg.returnValue = '';
      onClose();
    };
    dlg.addEventListener('close', handleClose);

    // Fallback light dismiss when closedBy is unsupported
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      if (lightDismiss && !('closedBy' in HTMLDialogElement.prototype)) {
        pressedOutside = isOutside(e);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (
        lightDismiss &&
        !('closedBy' in HTMLDialogElement.prototype) &&
        pressedOutside &&
        isOutside(e)
      ) {
        dlg.close();
      }
      pressedOutside = false;
    };

    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);

    return () => {
      dlg.removeEventListener('close', handleClose);
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    };
  }, [onClose, lightDismiss]);

  return (
    <dialog
      ref={dialogRef}
      className="cozy-dialog"
      aria-labelledby={titleId}
      {...({ closedby: lightDismiss ? 'any' : 'closerequest' } as Record<string, string>)}
    >
      <div className="dialog-inner">
        <div className="dialog-header">
          <h1 id={titleId} style={{ fontSize: '1.22rem' }}>
            {title}
          </h1>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
