import { Show, type Component } from "solid-js";
import { PopUp } from "../components/pop-up";
import InputError from "../components/input-error";
import Progress from "../components/progress";
import { Button } from "../components/button";
import type { DeletePregressEvent } from "../../utils/file-handle_bridge";
import { useAppContext, type ProgressReport } from "../providers/app";
import { fileName } from "../../utils/util";

interface DeleteFileProps{
    file?: string
    progressReport?: ProgressReport<DeletePregressEvent>,
    procced: (file?: string) =>void,
    cancel: () => void
}

const DeleteFile: Component<DeleteFileProps> = (props) =>{
    const { appState } = useAppContext();
    const name = () => props.file || appState().directory?.name || "this folder";
    const isFolder = () => !props.file || appState().directory?.files.some((item)=> item.isDir && item.name === props.file);

    const progress = () => props.progressReport?.progress;
    const failed = () => props.progressReport?.errorMessage;
    const running = () => progress() !== undefined && !failed();

    const actions = () => (
        <Show when={!running()}>
            <Button onClick={props.cancel}>{failed() ? "Close" : "Cancel"}</Button>
            <Button variant="danger" icon="trash" onClick={()=> props.procced(props.file)}>{failed() ? "Try again" : "Delete"}</Button>
        </Show>
    );

    return (
        <PopUp title={running() ? "Deleting" : `Delete ${isFolder() ? "folder" : "file"}?`} icon="trash" danger close={running() ? undefined : props.cancel} actions={running() ? undefined : actions()}>
            <Show when={progress()} fallback={
                <p><strong>{name()}</strong>{isFolder() ? " and everything in it" : ""} will be permanently deleted. This can't be undone.</p>
            }>
                <p><strong>{name()}</strong></p>
                <Progress value={progress()!.deleted} max={progress()!.total} label="Delete progress" start={fileName(progress()!.filePath)} end={`${progress()!.deleted} of ${progress()!.total}`} />
            </Show>
            <InputError message={failed()}/>
        </PopUp>
    );
}

export default DeleteFile;
