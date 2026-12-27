import { Show, type ParentComponent } from "solid-js";
import Modal from "./modal";
import { IconButton } from "./button";

interface PanelProps{
    title?: string,
    show?: boolean
    close: () => void
}

const Panel: ParentComponent<PanelProps> = (props) =>{
    return (
        <Show when={props.show}>
            <Modal class="panel" label={props.title} close={()=> props.close()}>
                <header class="panel-header">
                    <h2>{props.title}</h2>
                    <IconButton icon="close" label="Close" onClick={()=> props.close()} />
                </header>
                <div class="panel-content">{props.children}</div>
            </Modal>
        </Show>
    );
}

export default Panel;
