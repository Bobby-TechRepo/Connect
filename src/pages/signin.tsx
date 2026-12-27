import { createSignal, Match, Show, Switch } from "solid-js";
import { render } from "solid-js/web";
import { SystmeProvider, useSystem } from "./providers/system";
import Login from "./components/login";
import SignUp from "./components/signup";
import CreatePassword from "./components/create-password";
import Loading from "./components/loading";
import EmptyState from "./components/empty-state";
import { Button } from "./components/button";
import { applyTheme } from "../utils/theme";

const Signin = () =>{
    const { systemState } = useSystem();
    const [state, setState] = createSignal<"login" | "signup">("login");
    const invite = new URLSearchParams(window.location.search).get("invite");

    const canSignUp = () => !invite && systemState().data?.allowGuestSignup === true;
    const isSignUp = () => canSignUp() && state() === "signup";

    const heading = () =>{
        if(invite){
            return { title: "Create your password", text: "Your account is ready. Choose a password to start using it." };
        }
        return isSignUp() ?
            { title: "Register as a guest", text: "Guests can browse and stream files, but not change them." } :
            { title: "Sign in", text: "Enter the email and password of your account." };
    }

    return (
        <div class="signin">
            <div class="signin-aside">
                <div class="signin-pitch">
                    <h2>Your files, from any device</h2>
                    <p>Browse, stream and manage the files on this computer from a browser.</p>
                </div>
            </div>
            <main class="signin-main">
                <div class="signin-card">
                    <div class="signin-brand">
                        <img src="/assets/images/logo.png" alt="" width="40" height="40" />
                        <span>{systemState().data?.siteName}</span>
                    </div>
                    <h1>{heading().title}</h1>
                    <p class="signin-text">{heading().text}</p>
                    <Show when={canSignUp()}>
                        <div class="segmented signin-switch" role="group" aria-label="Account">
                            <button type="button" aria-pressed={!isSignUp()} onClick={()=> setState("login")}>Sign in</button>
                            <button type="button" aria-pressed={isSignUp()} onClick={()=> setState("signup")}>Register as guest</button>
                        </div>
                    </Show>
                    <Switch fallback={<Login />}>
                        <Match when={invite}><CreatePassword token={invite!} /></Match>
                        <Match when={isSignUp()}><SignUp /></Match>
                    </Switch>
                </div>
            </main>
        </div>
    );
}

const Page = () =>{
    const { systemState } = useSystem();
    
    return (
        <Switch fallback={<div class="screen"><Loading /></div>}>
            <Match when={systemState().data}><Signin /></Match>
            <Match when={systemState().error}>
                <div class="screen">
                    <EmptyState icon="alert" title="Connect is unavailable" message={String(systemState().error)}>
                        <Button variant="primary" icon="refresh" onClick={()=> window.location.reload()}>Reload</Button>
                    </EmptyState>
                </div>
            </Match>
        </Switch>
    );
}

const root = document.getElementById("root");
if(root){
    applyTheme();
    render(() => (
        <SystmeProvider>
            <Page />
        </SystmeProvider>
    ), root);
}else{
    console.log("root element not found");
}
