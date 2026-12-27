import { For, onMount } from "solid-js";
import { useUserContext } from "../providers/user";
import type { Notification } from "../../common";
import Icon, { type IconName } from "./icon";
import { IconButton } from "./button";
import EmptyState from "./empty-state";

const icons: Record<Notification["ntype"], IconName> = { info: "info", important: "alert", error: "alert" };

const Notifiaction = (props: { notification: Notification }) =>{
    const { deleteNotification } = useUserContext();

    return (
        <li class={`notification notification-${props.notification.ntype}`} classList={{ "notification-new": !props.notification.seen }}>
            <Icon name={icons[props.notification.ntype]} />
            <div class="notification-text">
                <p>{props.notification.message}</p>
                <time>{new Date(props.notification.createdAt).toLocaleString()}</time>
            </div>
            <IconButton icon="close" label="Delete notification" size={16} onClick={() => deleteNotification(props.notification.id)} />
        </li>
    );
}

const Notifiactions = () =>{
    const { sessionState, markNotificationsAsSeen } = useUserContext();

    const newestFirst = () => [...sessionState().data?.notifications ?? []].sort((a, b)=> new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    
    // on mount, send a request to mark the notification as read
    onMount(() => {
        const ids = newestFirst().filter((notif) => !notif.seen).map((notif) => notif.id);
        if(ids.length > 0){
            markNotificationsAsSeen(ids);
        }
    });

    return (
        <ul class="notifications">
            <For each={newestFirst()} fallback={<EmptyState icon="bell" title="No notifications" message="File changes made by other people show up here." />}>
                {(item) => <Notifiaction notification={item} />}
            </For>
        </ul>
    );
}

export default Notifiactions;
