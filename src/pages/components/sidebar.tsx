import { For, Show, type Component } from "solid-js";
import { useAppContext } from "../providers/app";
import Icon, { type IconName } from "./icon";
import Modal from "./modal";
import DriveUsage, { driveIcons } from "./drive-usage";
import { driveOf, formatDrive } from "../../utils/util";
import { IconButton } from "./button";

const libraries: { name: string, icon: IconName }[] = [
    { name: "Home", icon: "home" },
    { name: "Desktop", icon: "desktop" },
    { name: "Documents", icon: "document" },
    { name: "Downloads", icon: "download" },
    { name: "Music", icon: "music" },
    { name: "Pictures", icon: "picture" },
    { name: "Videos", icon: "video" }
];

const Libraries: Component<{ selected?: () => void }> = (props) =>{
    const { appState, goto, closeStream, drives } = useAppContext();

    // a folder deep inside a library still belongs to it, anything else belongs to Home
    const current = () =>{
        const drive = driveOf(appState().directory?.path);
        if(drive){
            return drive;
        }
        const first = appState().directory?.path.split("/")[1];
        return libraries.find(({ name }) => name === first)?.name ?? "Home";
    }

    const open = (name: string) =>{
        closeStream();
        goto(name === "Home" ? "/" : `/${name}`);
        props.selected?.();
    }

    return (
        <nav class="nav" aria-label="Library">
            <For each={libraries}>
                {({ name, icon }) => (
                    <button type="button" class="nav-item" classList={{ "nav-item-active": current() === name }} aria-current={current() === name ? "page" : undefined} title={name} onClick={()=> open(name)}>
                        <Icon name={icon} />
                        <span>{name}</span>
                    </button>
                )}
            </For>
            <Show when={drives().length > 0}>
                <h2 class="nav-heading">Drives</h2>
                <For each={drives()}>
                    {(drive) => (
                        <button type="button" class="nav-item nav-drive" classList={{ "nav-item-active": current() === drive.letter }} aria-current={current() === drive.letter ? "page" : undefined} title={formatDrive(drive)} onClick={()=> open(drive.letter)}>
                            <Icon name={driveIcons[drive.type]} />
                            <span class="nav-letter">{drive.letter}</span>
                            <span class="nav-drive-text">
                                <span>{formatDrive(drive)}</span>
                                <DriveUsage drive={drive} />
                            </span>
                        </button>
                    )}
                </For>
            </Show>
        </nav>
    );
}

// Always visible on wide screens, icons only on tablets, and a drawer on phones
const SideBar: Component<{ drawerOpen: boolean, closeDrawer: () => void }> = (props) =>{
    return (
        <>
            <aside class="sidebar"><Libraries /></aside>
            <Show when={props.drawerOpen}>
                <Modal class="panel drawer" label="Library" close={()=> props.closeDrawer()}>
                    <header class="panel-header">
                        <h2>Library</h2>
                        <IconButton icon="close" label="Close" onClick={()=> props.closeDrawer()} />
                    </header>
                    <div class="panel-content"><Libraries selected={()=> props.closeDrawer()} /></div>
                </Modal>
            </Show>
        </>
    );
}

export default SideBar;
