import { onCleanup, onMount, type ParentComponent } from "solid-js";

interface ModalProps{
    class: string,
    label?: string,
    // left out while the dialog can't be closed, such as during a copy
    close?: () => void
}

// A native dialog: the browser keeps the focus inside, handles Escape and blocks the page behind it.
const Modal: ParentComponent<ModalProps> = (props) =>{
    let dialog: HTMLDialogElement | undefined;
    let pressedBackdrop = false;
    let open = true;

    onMount(()=> dialog!.showModal());
    onCleanup(()=>{
        open = false;
        dialog?.close(); // gives the focus back to what opened the dialog
    });

    const onCancel = (event: Event) =>{
        if(event.target === dialog){
            event.preventDefault();
            props.close?.();
        }
    }

    // some browsers close the dialog on a second Escape, whatever onCancel says
    const onClose = () =>{
        if(!open){
            return;
        }
        if(props.close){
            props.close();
        }else{
            dialog!.showModal();
        }
    }

    // both the press and the release have to be outside, so selecting text past the edge doesn't close it
    const onMouseDown = (event: MouseEvent) =>{ pressedBackdrop = event.target === dialog; }
    const onClick = (event: MouseEvent) =>{
        if(pressedBackdrop && event.target === dialog){
            props.close?.();
        }
    }

    return (
        <dialog ref={dialog} class={props.class} aria-label={props.label} closedby="closerequest" onCancel={onCancel} onClose={onClose} onMouseDown={onMouseDown} onClick={onClick}>
            <div class="modal-body">{props.children}</div>
        </dialog>
    );
}

export default Modal;
