import { useEffect, useRef, useState, type ReactNode } from 'react';

interface AnimatedDropdownProps {
  open: boolean;
  onClose: () => void;
  align?: 'left' | 'right';
  widthClass?: string;
  children: ReactNode;
}

export function AnimatedDropdown({
  open,
  onClose,
  align = 'right',
  widthClass = 'w-52',
  children,
}: AnimatedDropdownProps) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setVisible(false);
      const timer = window.setTimeout(() => setMounted(false), 160);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current && !panelRef.current.contains(target)) {
        // Defer slightly so toggle button click handlers don't immediately re-open
        const parent = panelRef.current.parentElement;
        if (parent && parent.contains(target)) return;
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div
      ref={panelRef}
      className={`absolute ${
        align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
      } mt-2 z-40 ${widthClass} bg-white border border-neutral-200 rounded-xl shadow-lg py-1.5 transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none ${
        visible
          ? 'opacity-100 scale-100 translate-y-0'
          : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
      }`}
    >
      {children}
    </div>
  );
}
