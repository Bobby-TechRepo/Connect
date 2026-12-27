import { Show, type Component } from "solid-js";
import { useAppContext } from "../providers/app";
import { useAccess } from "../../utils/access-hook";
import Menu, { MenuItem, MenuSeparator } from "./menu";

interface ContextMenuProps{
    x: number, y: number,
    close: () => void,
    upload: () => void,
    create: () => void,
    // the home folder can't be deleted
    delete?: () => void
}

const ContextMenu: Component<ContextMenuProps> = (props) =>{
    const { appState, paste, reload } = useAppContext();
    const { canWrite } = useAccess();

    return (
        <Menu x={props.x} y={props.y} label="Folder actions" close={props.close}>
            <Show when={canWrite()}>
                <MenuItem id="menu-upload" icon="upload" label="Upload" onSelect={props.upload} />
                <MenuItem id="menu-create" icon="folderPlus" label="New folder" onSelect={props.create} />
                <Show when={appState().clipboard}>
                    <MenuItem id="menu-paste" icon="paste" label="Paste" onSelect={()=> paste()} />
                </Show>
            </Show>
            <MenuItem id="menu-refresh" icon="refresh" label="Refresh" onSelect={reload} />
            <Show when={canWrite() && props.delete}>
                <MenuSeparator />
                <MenuItem id="menu-directory-delete" icon="trash" label="Delete this folder" danger onSelect={()=> props.delete?.()} />
            </Show>
        </Menu>
    );
}

export default ContextMenu;
