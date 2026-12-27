import { createSignal, For, Match, Switch, type Component } from "solid-js";
import Profile from "./components/profile";
import Users from "./components/users";
import Settings from "./components/settings";
import EditProfile from "./components/edit-profile";
import ChangePassword from "./components/change-password";
import AddUser from "./components/add-user";
import EditUser from "./components/edit-user";
import Panel from "./components/panel";
import Notifiactions from "./components/notifications";
import TopBar from "./components/topbar";
import Icon, { type IconName } from "./components/icon";
import { AccountsStateProvider, useAccountsContext, type AccountsPages, type AccountsPanels } from "./providers/accounts";
import { useUserContext } from "./providers/user";
import type { User } from "../common";

interface AccountOption{ label: string, icon: IconName, page: AccountsPages }

const panelTitles: Partial<Record<AccountsPanels, string>> = {
    "Edit Profile": "Edit profile",
    "Change Password": "Change password",
    "Create User": "Add user",
    "User Details": "User details"
};

const AccountOptions: Component = () =>{
    const { sessionState } = useUserContext();
    const { choosePage, pageState } = useAccountsContext();

    const options = (): AccountOption[] =>[
        { label: "Profile", icon: "user", page: "profile" },
        ...(sessionState().data?.user.role === "admin" ? [{ label: "Users", icon: "users", page: "users" } as const] : []),
        { label: "Settings", icon: "settings", page: "settings" }
    ];

    return (
        <nav class="nav account-nav" aria-label="Account">
            <a class="nav-item" href="/" target="_self"><Icon name="arrowLeft" /><span>Files</span></a>
            <For each={options()}>
                {({ label, icon, page }) => (
                    <button type="button" class="nav-item" classList={{ "nav-item-active": pageState().currentPage === page }} aria-current={pageState().currentPage === page ? "page" : undefined} onClick={()=> choosePage(page)}>
                        <Icon name={icon} />
                        <span>{label}</span>
                    </button>
                )}
            </For>
        </nav>
    );
}

const Accounts = () => {
    const { pageState, openPanel, closePanel } = useAccountsContext();
    
    const [editingUser, setEditingUser] = createSignal<User>();
    const editUser = (user: User) =>{
        setEditingUser(user);
        openPanel("User Details");
    }

    const panel = () => pageState().panelState.panel;

    return (
        <div class="shell">
            <TopBar openNotifications={()=> openPanel("Notifications")} />
            <div class="account">
                <AccountOptions />
                <main class="account-page">
                    <Switch>
                        <Match when={pageState().currentPage === "profile"}>
                            <Profile />
                        </Match>
                        <Match when={pageState().currentPage === "users"}>
                            <Users edit={editUser}/>
                        </Match>
                        <Match when={pageState().currentPage === "settings"}>
                            <Settings />
                        </Match>
                    </Switch>
                </main>
            </div>
            <Panel title={panelTitles[panel()!] ?? panel()} show={pageState().panelState.show} close={closePanel}>
                <Switch>
                    <Match when={panel() === "Edit Profile"}>
                        <EditProfile />
                    </Match>
                    <Match when={panel() === "Change Password"}>
                        <ChangePassword />
                    </Match>
                    <Match when={panel() === "Create User"}>
                        <AddUser />
                    </Match>
                    <Match when={panel() === "User Details"}>
                        <EditUser user={editingUser()!}/>
                    </Match>
                    <Match when={panel() === "Notifications"}>
                        <Notifiactions />
                    </Match>
                </Switch>
            </Panel>
        </div>
    );
}

export default () =>{
    return (
        <AccountsStateProvider>
            <Accounts />
        </AccountsStateProvider>
    );
};
