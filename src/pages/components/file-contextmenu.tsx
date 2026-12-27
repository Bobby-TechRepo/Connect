import { Show, type Component } from "solid-js";
import { encodePath, isVideoOrAudio } from "../../utils/util";
import { useAppContext } from "../providers/app";
import type { DirectoryFile } from "../../repositories/files_repository";
import { useAccess } from "../../utils/access-hook";
import Menu, { MenuItem, MenuSeparator } from "./menu";

interface FileContextMenuProps{
    x: number, y: number,
    file: DirectoryFile,
    close: () => void
}

const FileContextMenu: Component<FileContextMenuProps> = (props) =>{
    const { canWrite, canDownload } = useAccess();
    const { goto, stream, deleteFile, appState, saveClipboard, paste } = useAppContext();
    
    const download = () =>{ window.location.href = `/download${encodePath(props.file.path)}`; }
    const open = () => props.file.isDir ? goto(props.file.path) : stream(props.file.name);

    return (
        <Menu x={props.x} y={props.y} label={`Actions for ${props.file.name}`} close={props.close}>
            <div class="menu-header"><strong>{props.file.name}</strong></div>
            <Show when={props.file.isDir || isVideoOrAudio(props.file.name)}>
                <MenuItem id="menu-open" icon={props.file.isDir ? "folder" : "play"} label={props.file.isDir ? "Open" : "Play"} onSelect={open} />
            </Show>
            <Show when={!props.file.isDir && canDownload()}>
                <MenuItem id="menu-download" icon="download" label="Download" onSelect={download} />
            </Show>
            <Show when={canWrite()}>
                <MenuItem id="menu-copy" icon="copy" label="Copy" onSelect={()=> saveClipboard({ file: props.file, command: "copy" })} />
                <MenuItem id="menu-cut" icon="folderMove" label="Move" onSelect={()=> saveClipboard({ file: props.file, command: "move" })} />
                <Show when={appState().clipboard && props.file.isDir}>
                    <MenuItem id="menu-paste" icon="paste" label="Paste into folder" onSelect={()=> paste(props.file)} />
                </Show>
                <MenuSeparator />
                <MenuItem id="menu-delete" icon="trash" label="Delete" danger onSelect={()=> deleteFile(props.file.name)} />
            </Show>
        </Menu>
    );
}

export default FileContextMenu;
