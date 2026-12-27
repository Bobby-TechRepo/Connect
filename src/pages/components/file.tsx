import FolderFill from "../vectors/folder_fill";
import FolderEmpty from "../vectors/foolder_empty";
import ArchiveIcon from "../vectors/archive";
import TextIcon from "../vectors/text";
import VideoIcon from "../vectors/video";
import DocumentIcon from "../vectors/document";
import ImageIcon from "../vectors/image";
import MusicIcon from "../vectors/music";
import GenericFileIcon from "../vectors/file";
import { useAppContext } from "../providers/app";
import { useUserContext } from "../providers/user";
import { createSignal, Match, Show, Switch, type Component } from "solid-js";
import { encodePath, formatBytes, isAudio, isImage, isVideo, isVideoOrAudio } from "../../utils/util";
import type { DirectoryFile } from "../../repositories/files_repository";
import { showToast } from "../../utils/toast";
import { IconButton } from "./button";

interface FileProps {
   file : DirectoryFile;
   canOpen: boolean;

   onContext: (event: MouseEvent)=>void
}

const hasExtension = (name: string, extensions: string[]) => extensions.includes(name.split(".").pop()?.toLowerCase() ?? "");

const FileIcon: Component<{ file: DirectoryFile, preview: boolean }> = (props) => {
    const size = "100%";
    const [failed, setFailed] = createSignal(false);
    const isEmpty = () => props.file.fileCount! + props.file.folderCount! === 0;

    return (
        <Switch fallback={<GenericFileIcon size={size} />}>
            <Match when={props.file.isDir}>
                <Show when={isEmpty()} fallback={<FolderFill size={size} />}><FolderEmpty size={size} /></Show>
            </Match>
            <Match when={isImage(props.file.name)}>
                <Show when={props.preview && !failed()} fallback={<ImageIcon size={size} />}>
                    <img class="file-preview" src={`/files${encodePath(props.file.path)}`} alt="" loading="lazy" onError={()=> setFailed(true)} />
                </Show>
            </Match>
            <Match when={hasExtension(props.file.name, ["pdf", "docx", "xlsx"])}><DocumentIcon size={size} /></Match>
            <Match when={hasExtension(props.file.name, ["txt"])}><TextIcon size={size} /></Match>
            <Match when={isAudio(props.file.name)}><MusicIcon size={size} /></Match>
            <Match when={isVideo(props.file.name)}><VideoIcon size={size} /></Match>
            <Match when={hasExtension(props.file.name, ["zip", "rar", "gz"])}><ArchiveIcon size={size} /></Match>
        </Switch>
    );
}

const details = (file: DirectoryFile) =>{
    if(!file.isDir){
        return formatBytes(file.size!);
    }
    const count = file.fileCount! + file.folderCount!;
    return count === 0 ? "Empty" : `${count} ${count === 1 ? "item" : "items"}`;
}

const FileView: Component<FileProps>  = (props) => {
    const { goto, stream } = useAppContext();
    const { sessionState } = useUserContext();

    const open = () => {
        if(props.file.isDir){
            goto(props.file.path);
        }else if(isVideoOrAudio(props.file.name)){
            stream(props.file.name);
        }else if(props.canOpen){
            window.open(`/files${encodePath(props.file.path)}`, "_blank", "noopener");
        }else{
            showToast("Guests can't open this file. Ask the admin to allow guest downloads.", "error");
        }
    }

    return (
        <li class="file" onContextMenu={(event)=> props.onContext(event)}>
            <button type="button" class="file-open" title={props.file.name} onClick={open}>
                <span class="file-icon"><FileIcon file={props.file} preview={props.canOpen && sessionState().data?.config.imagePreview === true} /></span>
                <span class="file-name">{props.file.name}</span>
                <span class="file-details">{details(props.file)}</span>
            </button>
            <IconButton icon="more" label={`Actions for ${props.file.name}`} class="file-more" onClick={(event)=> props.onContext(event)} />
        </li>
    );
}

export default FileView;
