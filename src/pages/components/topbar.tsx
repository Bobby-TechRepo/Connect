import { createSignal, Show, type Component } from "solid-js";
import { useUserContext } from "../providers/user";
import ThemeIcon from "./theme-icon";
import NotificationIcon from "./notifications-icon";
import Menu, { MenuItem, MenuSeparator } from "./menu";
import Icon from "./icon";
import Avatar from "./avatar";
import { IconButton } from "./button";
import { formatRole } from "../../utils/util";

interface TopBarProps {
    openNotifications?: ()=> void;
    // only pages with a sidebar have one
    openSidebar?: ()=> void;
}

const TopBar: Component<TopBarProps> = (props) =>{
    const { sessionState, logout } = useUserContext();
    const [menu, setMenu] = createSignal<{ x: number, y: number }>();
    const user = () => sessionState().data?.user;

    const openMenu = (event: MouseEvent & { currentTarget: HTMLElement }) =>{
        const { right, bottom } = event.currentTarget.getBoundingClientRect();
        setMenu({ x: right, y: bottom + 6 }); // the menu moves itself back inside the window
    }

    return (
        <header class="topbar">
            <Show when={props.openSidebar}>
                <IconButton icon="menu" label="Open library" class="topbar-toggle" onClick={()=> props.openSidebar?.()} />
            </Show>
            <a class="topbar-brand" href="/">
                <img src="/assets/images/logo.png" alt="" width="30" height="30" />
                <span>Connect</span>
            </a>
            <div class="topbar-actions">
                <NotificationIcon open={props.openNotifications}/>
                <ThemeIcon />
                <button type="button" class="account-button" aria-haspopup="menu" aria-expanded={menu() !== undefined} aria-label={`Account menu for ${user()?.username}`} onClick={openMenu}>
                    <Avatar name={user()?.username} />
                    <span class="account-name">{user()?.username}</span>
                    <Icon name="chevronDown" size={16} />
                </button>
            </div>
            <Show when={menu()}>
                <Menu x={menu()!.x} y={menu()!.y} label="Account" close={()=> setMenu(undefined)}>
                    <div class="menu-header">
                        <strong>{user()?.username}</strong>
                        <span>{formatRole(user()?.role)}</span>
                    </div>
                    <MenuItem icon="settings" label="Account and settings" onSelect={()=>{ window.location.href = "/accounts"; }} />
                    <MenuSeparator />
                    <MenuItem icon="logout" label="Log out" onSelect={logout} />
                </Menu>
            </Show>
        </header>
    );
}

export default TopBar;
