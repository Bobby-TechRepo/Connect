import { createSignal } from "solid-js";

export type ToastType = "success" | "error";
export interface Toast{ id: number, type: ToastType, message: string }

const [toasts, setToasts] = createSignal<Toast[]>([]);
let nextId = 0;

export { toasts };

export const dismissToast = (id: number) => setToasts(init => init.filter(toast => toast.id !== id));

// Shows a short message in the corner of the page. Errors stay longer, as they usually need to be read twice.
export const showToast = (message: string, type: ToastType = "success") =>{
    const id = nextId++;
    setToasts(init => [...init.slice(-2), { id, type, message }]);
    setTimeout(()=> dismissToast(id), type === "error" ? 8000 : 4000);
}
