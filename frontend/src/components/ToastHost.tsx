import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { clearToast } from "../store/portalSlice";

export function ToastHost() {
  const toast = useAppSelector((state) => state.portal.toast);
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      dispatch(clearToast());
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [toast, dispatch]);

  if (!toast) return null;

  const toneClass =
    toast.variant === "success"
      ? "bg-green-700"
      : toast.variant === "error"
        ? "bg-red-700"
        : "bg-gray-900";

  return (
    <div className="fixed right-6 bottom-6 z-50 pointer-events-none" aria-live="polite">
      <div
        key={toast.id}
        className={`pointer-events-auto ${toneClass} text-white text-[12px] font-medium leading-4 px-3.5 py-2.5 rounded-[6px] shadow-lg max-w-[340px]`}
      >
        {toast.message}
      </div>
    </div>
  );
}
