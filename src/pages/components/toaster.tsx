import { createEffect, For } from "solid-js";
import { dismissToast, toasts } from "../../utils/toast";
import Icon from "./icon";
import { IconButton } from "./button";

const Toaster = () =>{
    let container: HTMLDivElement | undefined;

    // a popover is shown above open dialogs, but only above those opened before it
    createEffect(()=>{
        if(container?.matches(":popover-open")){
            container.hidePopover();
        }
        if(toasts().length > 0){
            container?.showPopover();
        }
    });

    return (
        <div ref={container} class="toaster" popover="manual" role="status" aria-live="polite">
            <For each={toasts()}>
                {(toast) => (
                    <div class={`toast toast-${toast.type}`}>
                        <Icon name={toast.type === "error" ? "alert" : "check"} />
                        <span>{toast.message}</span>
                        <IconButton icon="close" label="Dismiss" size={16} onClick={()=> dismissToast(toast.id)} />
                    </div>
                )}
            </For>
        </div>
    );
}

export default Toaster;
