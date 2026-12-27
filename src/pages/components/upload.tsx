import { createSignal, For, Show } from "solid-js";
import { useAppContext } from "../providers/app";
import { useUploadContext } from "../providers/upload";
import { formatBytes } from "../../utils/util";
import InputError from "./input-error";
import Progress from "./progress";
import Icon from "./icon";
import { Button } from "./button";

const Upload = () =>{
    const { appState } = useAppContext();
    const { upload, uploadState } = useUploadContext();

    const [file, setFile] = createSignal<File>();
    const [dragging, setDragging] = createSignal(false);
    let input: HTMLInputElement | undefined;

    const onDragOver = (event: DragEvent) =>{
        event.preventDefault();
        setDragging(true);
    }

    const onDrop = (event: DragEvent) =>{
        event.preventDefault();
        setDragging(false);

        const dropped = event.dataTransfer?.files[0];
        if(dropped && !uploadState().loading){
            // the form sends what is in its input, so the dropped file goes there, and one at a time
            const transfer = new DataTransfer();
            transfer.items.add(dropped);
            input!.files = transfer.files;
            setFile(dropped);
        }
    }

    return (
        <div class="upload">
            <form class="form" onSubmit={upload}>
                <label class="dropzone" classList={{ "dropzone-active": dragging(), "dropzone-disabled": uploadState().loading }} onDragOver={onDragOver} onDragLeave={()=> setDragging(false)} onDrop={onDrop}>
                    <input ref={input} type="file" name="file" class="visually-hidden" disabled={uploadState().loading} onChange={(event)=> setFile(event.currentTarget.files?.[0])} />
                    <span class="state-icon"><Icon name={file() ? "document" : "upload"} size={28} /></span>
                    <Show when={file()} fallback={<><strong>Choose a file</strong><span>or drop one here</span></>}>
                        <strong>{file()!.name}</strong>
                        <span>{formatBytes(file()!.size)}. Click to choose another.</span>
                    </Show>
                </label>
                <input type="hidden" name="dest" value={appState().directory?.path ?? "/"} />
                <p class="field-hint">Saves to <strong>{appState().directory?.name}</strong></p>
                <Show when={uploadState().loading}>
                    <Progress value={uploadState().progress} max={100} label="Upload progress" start={uploadState().progress < 100 ? "Uploading" : "Saving"} end={`${uploadState().progress}%`} />
                </Show>
                <InputError message={uploadState().error} />
                <Button type="submit" variant="primary" icon="upload" full loading={uploadState().loading} disabled={!file()}>Upload</Button>
            </form>
            <Show when={uploadState().uploads.length > 0}>
                <h3>Uploaded</h3>
                <ul class="rows">
                    <For each={uploadState().uploads}>
                        {(item)=> (
                            <li class="row">
                                <Icon name="check" />
                                <div class="row-text">
                                    <span>{item.filename}</span>
                                    <small>{formatBytes(item.size)} in {item.dest}</small>
                                </div>
                            </li>
                        )}
                    </For>
                </ul>
            </Show>
        </div>
    );
}

export default Upload;
