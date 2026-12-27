import { Show, type Component } from "solid-js";
import { useUserContext } from "../providers/user";
import { IconButton } from "./button";

interface NotificationIconProps{
    open?: ()=>void
}

const NotificationIcon: Component<NotificationIconProps> = (props) =>{
    const { sessionState } = useUserContext();

    const unseen = () => sessionState().data?.notifications.filter((init)=> !init.seen).length ?? 0;

    return (
        <Show when={sessionState().data?.config.notifications === true}>
            <IconButton icon="bell" label={unseen() > 0 ? `Notifications, ${unseen()} new` : "Notifications"} onClick={()=> props.open?.()}>
                <Show when={unseen() > 0}>
                    <span class="badge">{ unseen() > 99 ? "99+" : unseen() }</span>
                </Show>
            </IconButton>
        </Show>
    );
}

export default NotificationIcon;
