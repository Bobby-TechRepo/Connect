import { Show, type Component } from "solid-js";
import type { CopyProgressEvent } from "../../utils/file-handle_bridge";
import { PopUp } from "../components/pop-up";
import InputError from "../components/input-error";
import Progress from "../components/progress";
import { Button } from "../components/button";
import type { ProgressReport } from "../providers/app";
import { fileName, formatBytes } from "../../utils/util";

interface FileCopyingProps{
    file: string,
    destination: string,
    progressReport?: ProgressReport<CopyProgressEvent>,
    close: () => void
}

const FileCopying: Component<FileCopyingProps> = (props) =>{
    const progress = () => props.progressReport?.progress;
    const failed = () => props.progressReport?.errorMessage;

    return (
        <PopUp title={failed() ? "Copy failed" : "Copying"} icon="copy" danger={Boolean(failed())} close={props.close} actions={<Button onClick={props.close}>{failed() ? "Close" : "Hide"}</Button>}>
            <p><strong>{props.file}</strong> to <strong>{fileName(props.destination) || "Home"}</strong></p>
            <Show when={!failed()}>
                <Progress value={progress()?.bytes_copied ?? 0} max={progress()?.total_bytes ?? 1} label="Copy progress" 
                    start={progress() ? `${formatBytes(progress()!.bytes_copied)} of ${formatBytes(progress()!.total_bytes)}` : "Starting"}
                    end={progress() ? `${progress()!.files_copied} of ${progress()!.total_files} files` : ""} />
                <p class="field-hint">The copy continues if you hide this.</p>
            </Show>
            <InputError message={failed()}/>
        </PopUp>
    );
}

export default FileCopying;
