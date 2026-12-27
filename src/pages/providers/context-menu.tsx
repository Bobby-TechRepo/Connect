import { createContext, createSignal, useContext, type ParentComponent } from "solid-js";
import type { DirectoryFile } from "../../repositories/files_repository";

type ContextMenuStatus = {
    x: number, y: number,
    show: "file" | "directory" | "none",

    file?: DirectoryFile
}

type ContextMenuType = {
    status: () => ContextMenuStatus,
    clear: () => void,
    showFileContext: (event: MouseEvent, file: DirectoryFile) => void,
    showDirectoryContext: (event: MouseEvent) => void
}

const ContextMenuContext = createContext<ContextMenuType>();

const ContextMenuProvider: ParentComponent = (props) =>{
    const [status, setStatus] = createSignal<ContextMenuStatus>({ show: "none", x: 0, y: 0 });

    const show = (event: MouseEvent, show: "file" | "directory", file?: DirectoryFile) =>{
        event.preventDefault();
        event.stopPropagation();

        // a button pressed from the keyboard has no pointer position, so the menu opens next to it
        const isKeyboard = event.clientX === 0 && event.clientY === 0;
        const { left, bottom } = (event.target as Element).getBoundingClientRect();
        setStatus({ show, file, x: isKeyboard ? left : event.clientX, y: isKeyboard ? bottom : event.clientY });
    }

    const contextMenuType: ContextMenuType = {
        status,
        clear: () => setStatus({ show: "none", x: 0, y: 0 }),
        showFileContext: (event, file) => show(event, "file", file),
        showDirectoryContext: (event) => show(event, "directory")
    };

    return (
        <ContextMenuContext.Provider value={contextMenuType}>
            {props.children}
        </ContextMenuContext.Provider>
    );
}

const useContextMenuContext = () =>{
    const context = useContext(ContextMenuContext);
    if(!context){
        throw new Error("useContextMenuContext must be used within an ContextMenuProvider");
    }
    return context;
}

export { ContextMenuProvider, useContextMenuContext };
