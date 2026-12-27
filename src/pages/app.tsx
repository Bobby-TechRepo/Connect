import { createSignal, Match, Show, Switch } from "solid-js";
import Directory from "./components/directory";
import SideBar from "./components/sidebar";
import Streaming from "./components/streaming";
import TopBar from "./components/topbar";
import { AppProvider, useAppContext } from "./providers/app";
import { UploadContextProvider } from "./providers/upload";
import Notifiactions from "./components/notifications";
import Upload from "./components/upload";
import Panel from "./components/panel";

export const App = () =>{
    const { pageState, closePanel, openPanel } = useAppContext();
    const [drawerOpen, setDrawerOpen] = createSignal(false);

    return (
        <div class="shell">
            <TopBar openNotifications={()=> openPanel("Notifications")} openSidebar={()=> setDrawerOpen(true)} />
            <div class="shell-body">
                <SideBar drawerOpen={drawerOpen()} closeDrawer={()=> setDrawerOpen(false)} />
                <Show when={pageState().currentPage === "Streaming"} fallback={<Directory />}>
                    <Streaming />
                </Show>
            </div>
            <Panel title={pageState().panelState.panel === "Upload File" ? "Upload a file" : pageState().panelState.panel} show={pageState().panelState.show} close={closePanel}>
                <Switch>
                    <Match when={pageState().panelState.panel === "Notifications"}>
                        <Notifiactions />
                    </Match>
                    <Match when={pageState().panelState.panel === "Upload File"}>
                        <Upload />
                    </Match> 
                </Switch>
            </Panel>
        </div>
    );
}

export default () =>{
    return (
        <AppProvider>
            <UploadContextProvider>
                <App />
            </UploadContextProvider>
        </AppProvider>
    );
};
