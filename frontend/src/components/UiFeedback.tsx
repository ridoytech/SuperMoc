'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, Trash2, X, XCircle } from 'lucide-react';
import { SPRING_SNAPPY } from '@/components/MotionPrimitives';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface UiFeedbackContextValue {
  toast: {
    success: (message: string) => void;
    error: (message: string) => void;
    info: (message: string) => void;
  };
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const UiFeedbackContext = createContext<UiFeedbackContextValue | null>(null);

export function UiFeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const pushToast = useCallback((kind: ToastKind, message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 10000);
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const closeConfirm = useCallback(
    (result: boolean) => {
      if (!confirmState) return;
      confirmState.resolve(result);
      setConfirmState(null);
    },
    [confirmState],
  );

  useEffect(() => {
    if (!confirmState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConfirm(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmState, closeConfirm]);

  const value: UiFeedbackContextValue = {
    toast: {
      success: (m) => pushToast('success', m),
      error: (m) => pushToast('error', m),
      info: (m) => pushToast('info', m),
    },
    confirm,
  };

  return (
    <UiFeedbackContext.Provider value={value}>
      {children}

      {/* Apple Frosted Toast Stack */}
      <div className="toast-stack" role="region" aria-live="polite" aria-label="Notifications">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.94 }}
              transition={SPRING_SNAPPY}
              className={`toast-pill ${t.kind}`}
            >
              <span className="toast-icon" aria-hidden="true">
                {t.kind === 'success' ? (
                  <CheckCircle2 size={17} strokeWidth={2} />
                ) : t.kind === 'error' ? (
                  <XCircle size={17} strokeWidth={2} />
                ) : (
                  <Info size={17} strokeWidth={2} />
                )}
              </span>
              <span className="toast-msg">{t.message}</span>
              <button
                type="button"
                className="toast-close"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
              >
                <X size={14} strokeWidth={2} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Custom Apple Confirm Alert Modal */}
      <AnimatePresence>
        {confirmState && (
          <motion.div
            className="confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) closeConfirm(false);
            }}
          >
            <motion.div
              className="confirm-modal"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={SPRING_SNAPPY}
            >
              <div
                className={`confirm-badge ${confirmState.options.destructive ? 'danger' : 'warn'}`}
                aria-hidden="true"
              >
                {confirmState.options.destructive ? (
                  <Trash2 size={22} strokeWidth={1.9} />
                ) : (
                  <AlertTriangle size={22} strokeWidth={1.9} />
                )}
              </div>
              <h3 id="confirm-title" className="confirm-title">
                {confirmState.options.title}
              </h3>
              <p className="confirm-desc">{confirmState.options.message}</p>
              <div className="confirm-actions">
                <button type="button" className="btn btn-ghost" onClick={() => closeConfirm(false)}>
                  {confirmState.options.cancelLabel || 'Cancel'}
                </button>
                <button
                  type="button"
                  className={`btn ${confirmState.options.destructive ? 'btn-solid-danger' : 'btn-primary'}`}
                  onClick={() => closeConfirm(true)}
                >
                  {confirmState.options.confirmLabel || 'Confirm'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </UiFeedbackContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(UiFeedbackContext);
  if (!ctx) throw new Error('useToast must be used within UiFeedbackProvider');
  return ctx.toast;
}

export function useConfirm() {
  const ctx = useContext(UiFeedbackContext);
  if (!ctx) throw new Error('useConfirm must be used within UiFeedbackProvider');
  return ctx.confirm;
}
