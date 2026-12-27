import type { JSX, ParentComponent } from "solid-js";
import Icon, { type IconName } from "./icon";

// Fills a page or a panel that has nothing to show, with the action that helps as its children
const EmptyState: ParentComponent<{ icon: IconName, title: string, message?: JSX.Element }> = (props) =>{
    return (
        <div class="state">
            <span class="state-icon"><Icon name={props.icon} size={28} /></span>
            <h2>{props.title}</h2>
            <p>{props.message}</p>
            <div class="state-actions">{props.children}</div>
        </div>
    );
}

export default EmptyState;
