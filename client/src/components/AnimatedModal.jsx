import { useEffect, useRef, useState } from 'react';

const CLOSE_DURATION_MS = 250;

export default function AnimatedModal({
  open,
  onClose,
  labelledBy,
  panelClassName = '',
  backdropClassName = '',
  closeOnBackdrop = true,
  children
}) {
  const [mounted, setMounted] = useState(Boolean(open));
  const [entered, setEntered] = useState(false);
  const closeTimerRef = useRef(null);
  const raf1Ref = useRef(0);
  const raf2Ref = useRef(0);

  useEffect(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    cancelAnimationFrame(raf1Ref.current);
    cancelAnimationFrame(raf2Ref.current);

    if (open) {
      setMounted(true);
      raf1Ref.current = requestAnimationFrame(() => {
        raf2Ref.current = requestAnimationFrame(() => {
          setEntered(true);
        });
      });
    } else if (mounted) {
      setEntered(false);
      closeTimerRef.current = setTimeout(() => {
        setMounted(false);
      }, CLOSE_DURATION_MS);
    }

    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      cancelAnimationFrame(raf1Ref.current);
      cancelAnimationFrame(raf2Ref.current);
    };
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!mounted) return null;

  return (
    <div
      data-modal-state={entered ? 'open' : 'closing'}
      onClick={closeOnBackdrop ? () => onClose?.() : undefined}
      className={`fixed inset-0 z-50 bg-navy/50 dark:bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4 ${
        entered
          ? 'opacity-100 pointer-events-auto transition-opacity duration-300 ease-out'
          : 'opacity-0 pointer-events-none transition-opacity duration-[240ms] ease-in'
      } ${backdropClassName}`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          entered
            ? 'opacity-100 scale-100 translate-y-0 transition-[opacity,transform] duration-300 ease-out'
            : 'opacity-0 scale-95 translate-y-2 transition-[opacity,transform] duration-[240ms] ease-in'
        } ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
