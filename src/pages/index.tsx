import { Route, Router } from "@solidjs/router";
import { render } from "solid-js/web";
import { lazy, Match, Switch, type Component } from "solid-js";
import { UserProvider, useUserContext } from "./providers/user";
import Loading from "./components/loading";
import EmptyState from "./components/empty-state";
import Toaster from "./components/toaster";
import { Button } from "./components/button";
import { applyTheme } from "../utils/theme";

const App = lazy(() => import("./app"));
const Accounts = lazy(() => import("./accounts"));

const Screen: Component = () => {
    const { sessionState } = useUserContext();
    
    return (
        <Switch>
            <Match when={sessionState().loading}>
                <div class="screen"><Loading message="Loading Connect..." /></div>
            </Match>
            <Match when={sessionState().data}>
                <Router>
                    <Route path="*" component={App} />
                    <Route path="/accounts" component={Accounts} />
                </Router>
            </Match>
            <Match when={sessionState().error && !sessionState().loading}>
                <div class="screen">
                    <EmptyState icon="alert" title="Connect is unavailable" message={String(sessionState().error)}>
                        <Button variant="primary" icon="refresh" onClick={()=> window.location.reload()}>Reload</Button>
                    </EmptyState>
                </div>
            </Match>
        </Switch>
    );
};

const root = document.getElementById("root");
if(root){
    applyTheme();
    render(() => (
        <UserProvider>
            <Screen />
            <Toaster />
        </UserProvider>
    ), root);
}else{
    console.log("root element not found");
}
