// The one modal: the Astryx Dialog (native <dialog>, top layer) spread over the
// whole view with no paint of its own (.modal in index.css), so each caller keeps
// its own dim, sheet or card. Mount it to open it. The kit brings the behaviour:
// focus moves in (to a [data-autofocus] element, else the first control), Tab
// stays in, the page behind is inert, Escape asks the top modal only (onClose),
// and focus returns to the opener. The caller closes on a tap on its own dim.
import { useEffect, useRef, type ReactNode } from "react";
import { Dialog } from "@astryxdesign/core";
import { pushModal } from "../lib/topModal";

interface ModalProps {
  label: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  [data: `data-${string}`]: string | boolean | undefined;
}

export function Modal({ label, onClose, children, className = "", ...data }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => pushModal(ref.current!), []);
  return (
    <Dialog
      ref={ref}
      isOpen
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      purpose="form"
      variant="fullscreen"
      padding={0}
      aria-label={label}
      className={`modal ${className}`}
      {...data}
    >
      {children}
    </Dialog>
  );
}
