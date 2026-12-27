import { createSignal, type Component } from "solid-js";
import { PopUp } from "../components/pop-up";
import { Button } from "../components/button";
import type { User } from "../../common";

interface InviteLinkProps{
    user: User,
    invite: string,
    close: () => void
}

const InviteLink: Component<InviteLinkProps> = (props) =>{
    let input: HTMLInputElement | undefined;
    const [status, setStatus] = createSignal<"idle" | "copied" | "manual">("idle");

    const link = () => `${window.location.origin}/?invite=${props.invite}`;

    const copy = async () =>{
        input?.select();
        try{
            // only available over HTTPS or on localhost, elsewhere the link stays selected to be copied by hand
            await navigator.clipboard.writeText(link());
            setStatus("copied");
        }catch(error){
            console.error(error);
            setStatus("manual");
        }
    }

    return (
        <PopUp title="Invite link" icon="link" close={props.close} actions={
            <>
                <Button onClick={props.close}>Done</Button>
                <Button variant="primary" icon={status() === "copied" ? "check" : "copy"} onClick={copy}>{status() === "copied" ? "Copied" : "Copy link"}</Button>
            </>
        }>
            <p>Send this link to <strong>{props.user.username}</strong> to set a password. It works once and expires in 3 days.</p>
            <div class="field-box">
                <input ref={input} type="text" readOnly value={link()} aria-label="Invite link" onClick={(event)=> event.currentTarget.select()} />
            </div>
            <p class="field-hint" role="status">{status() === "manual" ? "The link is selected. Press Ctrl+C, or hold it on a phone, to copy it." : ""}</p>
        </PopUp>
    );
}

export default InviteLink;
