import { Show, type JSX, type ParentComponent } from "solid-js";
import Modal from "./modal";
import Icon, { type IconName } from "./icon";
import { IconButton } from "./button";

interface PopUpProps{
    title: string,
    icon?: IconName,
    danger?: boolean,
    close?: () => void,
    actions?: JSX.Element
}

export const PopUp: ParentComponent<PopUpProps> = (props) =>{
    return (
        <Modal class="popup" label={props.title} close={props.close}>
            <header class="popup-header">
                <Show when={props.icon}>
                    <span class="popup-icon" classList={{ "popup-icon-danger": props.danger }}><Icon name={props.icon!} /></span>
                </Show>
                <h2>{props.title}</h2>
                <Show when={props.close}>
                    <IconButton icon="close" label="Close" onClick={()=> props.close?.()} />
                </Show>
            </header>
            <div class="popup-content">{props.children}</div>
            <Show when={props.actions}>
                <footer class="popup-actions">{props.actions}</footer>
            </Show>
        </Modal>
    );
}
