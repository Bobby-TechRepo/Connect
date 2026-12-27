import { createEffect, createSignal, For, Match, on, Show, Switch } from "solid-js";
import { useAppContext } from "../providers/app";
import FileView from "./file";
import PathBar from "./pathbar";
import SearchBar from "./searchbar";
import FileContextMenu from "./file-contextmenu";
import Loading from "./loading";
import HorizontalLoading from "./horizontal-loader";
import ContextMenu from "./contextmenu";
import EmptyState from "./empty-state";
import { Button, IconButton } from "./button";
import { useContextMenuContext } from "../providers/context-menu";
import { useAccess } from "../../utils/access-hook";
import { formatDrive, isRootPath } from "../../utils/util";
import DriveDetails from "./drive-details";

type View = "grid" | "list";

const Files = (props: { filter: string, view: View }) =>{
    const { appState, openPanel } = useAppContext();
    const { showFileContext } = useContextMenuContext();
    const { canWrite, canDownload } = useAccess();

    const files = () =>{
        const filter = props.filter.trim().toLowerCase();
        return appState().directory!.files.filter((file)=> file.name.toLowerCase().includes(filter));
    }

    const nothing = () => (
        <Show when={props.filter.trim()} fallback={
            <EmptyState icon="folder" title="This folder is empty" message={canWrite() ? "Upload a file or create a folder to get started." : undefined}>
                <Show when={canWrite()}><Button variant="primary" icon="upload" onClick={()=> openPanel("Upload File")}>Upload</Button></Show>
            </EmptyState>
        }>
            <EmptyState icon="search" title="No matches" message={`Nothing in this folder matches "${props.filter.trim()}".`} />
        </Show>
    );

    return (
        <Show when={files().length > 0} fallback={nothing()}>
            <ul class={`files files-${props.view}`}>
                <For each={files()}>
                    {(item) => <FileView file={item} canOpen={canDownload()} onContext={(event)=> showFileContext(event, item)} />}
                </For>
            </ul>
        </Show>
    );
}

const ClipboardBar = () =>{
    const { appState, paste, clearClipboard } = useAppContext();
    const clipboard = () => appState().clipboard!;

    return (
        <div class="clipboard-bar" role="status">
            <span>{clipboard().command === "copy" ? "Copy" : "Move"} <strong>{clipboard().file.name}</strong></span>
            <Button variant="ghost" onClick={clearClipboard}>Cancel</Button>
            <Button variant="primary" icon="paste" onClick={()=> paste()}>Paste here</Button>
        </div>
    );
}

const Directory = () => {
    const { appState, deleteSelf, openPanel, create, goto, reload, drives } = useAppContext();
    const { showDirectoryContext, status, clear } = useContextMenuContext();
    const { canWrite } = useAccess();

    const [filter, setFilter] = createSignal("");
    const [view, setView] = createSignal<View>(localStorage.getItem("view") === "list" ? "list" : "grid");

    const chooseView = (view: View) =>{
        setView(view);
        localStorage.setItem("view", view);
    }

    // a filter typed for one folder shouldn't hide files in the next one
    createEffect(on(()=> appState().directory?.path, ()=> setFilter("")));

    const openUpload = () => openPanel("Upload File");
    const isRoot = () => isRootPath(appState().directory?.path);

    // set when the folder is the top of a drive
    const drive = () => drives().find(({ letter }) => `/${letter}` === appState().directory?.path);
    const name = () => drive() ? formatDrive(drive()!) : appState().directory!.name;

    return (
        <main class="directory">
            <Show when={appState().loading}><HorizontalLoading /></Show>
            <Switch fallback={<Loading message="Opening folder..." />}>
                <Match when={appState().error}>
                    <EmptyState icon="alert" title="This folder can't be opened" message={String(appState().error)}>
                        <Button icon="refresh" onClick={reload}>Try again</Button>
                        <Button variant="primary" icon="home" onClick={()=> goto("/")}>Go to Home</Button>
                    </EmptyState>
                </Match>
                <Match when={appState().directory}>
                    <div class="directory-header">
                        <PathBar path={appState().directory!.path} />
                        <div class="directory-title">
                            <h1 title={name()}>{name()}</h1>
                            <Show when={canWrite()}>
                                <div class="directory-actions">
                                    <Show when={!isRoot()}>
                                        <IconButton icon="trash" label="Delete this folder" danger onClick={deleteSelf} />
                                    </Show>
                                    <Button icon="folderPlus" onClick={create}>New folder</Button>
                                    <Button variant="primary" icon="upload" onClick={openUpload}>Upload</Button>
                                </div>
                            </Show>
                        </div>
                        <div class="directory-tools">
                            <SearchBar name={appState().directory!.name} value={filter()} onFilter={setFilter}/>
                            <IconButton icon="refresh" label="Refresh" onClick={reload} />
                            <div class="segmented" role="group" aria-label="View">
                                <IconButton icon="grid" label="Grid view" pressed={view() === "grid"} onClick={()=> chooseView("grid")} />
                                <IconButton icon="list" label="List view" pressed={view() === "list"} onClick={()=> chooseView("list")} />
                            </div>
                        </div>
                    </div>
                    <div class="directory-files" onContextMenu={showDirectoryContext}>
                        <Show when={drive()}>{(drive) => <DriveDetails drive={drive()} />}</Show>
                        <Files filter={filter()} view={view()} />
                    </div>
                    <Show when={canWrite() && appState().clipboard}><ClipboardBar /></Show>
                </Match>
            </Switch>
            <Show when={status().show === "file"}>
                <FileContextMenu x={status().x} y={status().y} file={status().file!} close={clear} />
            </Show>
            <Show when={status().show === "directory"}>
                <ContextMenu x={status().x} y={status().y} close={clear} upload={openUpload} create={create} delete={isRoot() ? undefined : deleteSelf} />
            </Show>
        </main>
    );
}

export default Directory;
