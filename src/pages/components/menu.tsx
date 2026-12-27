import { onCleanup, onMount, type Component, type ParentComponent } from "solid-js";
import { Portal } from "solid-js/web";
import Icon, { type IconName } from "./icon";

interface MenuProps{
    x: number,
    y: number,
    label: string,
    close: () => void
}

const MARGIN = 8;

// Opens at a point of the page and stays inside the window. On phones it is a sheet at the bottom.
const Menu: ParentComponent<MenuProps> = (props) =>{
    let menu: HTMLDivElement | undefined;
    const opener = document.activeElement as HTMLElement | null;

    const items = () => [...menu!.querySelectorAll<HTMLButtonElement>("[role=menuitem]")];

    const onKeyDown = (event: KeyboardEvent) =>{
        if(event.key === "Escape" || event.key === "Tab"){
            event.preventDefault();
            props.close();
        }else if(event.key === "ArrowDown" || event.key === "ArrowUp"){
            event.preventDefault();
            const list = items();
            const step = event.key === "ArrowDown" ? 1 : -1;
            const index = list.indexOf(document.activeElement as HTMLButtonElement);
            list[(index + step + list.length) % list.length]?.focus();
        }
    }

    onMount(()=>{
        const { width, height } = menu!.getBoundingClientRect();
        menu!.style.left = `${Math.max(MARGIN, Math.min(props.x, window.innerWidth - width - MARGIN))}px`;
        menu!.style.top = `${Math.max(MARGIN, Math.min(props.y, window.innerHeight - height - MARGIN))}px`;
        items()[0]?.focus({ preventScroll: true });
    });
    onCleanup(()=> opener?.focus({ preventScroll: true }));

    return (
        <Portal>
            <div class="menu-backdrop" onClick={()=> props.close()} onContextMenu={(event)=>{ event.preventDefault(); props.close(); }} />
            <div ref={menu} class="menu" role="menu" aria-label={props.label} onKeyDown={onKeyDown} onClick={()=> props.close()}>
                {props.children}
            </div>
        </Portal>
    );
}

export const MenuItem: Component<{ id?: string, icon: IconName, label: string, danger?: boolean, onSelect: () => void }> = (props) =>{
    return (
        <button type="button" id={props.id} role="menuitem" class="menu-item" classList={{ "menu-item-danger": props.danger }} onClick={()=> props.onSelect()}>
            <Icon name={props.icon} size={18} />
            <span>{props.label}</span>
        </button>
    );
}

export const MenuSeparator = () => <div class="menu-separator" role="separator" />;

export default Menu;
