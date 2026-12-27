import type { ParentComponent } from "solid-js";
import Icon, { type IconName } from "./icon";

const ProfileDetail: ParentComponent<{ icon: IconName, label: string, value?: string }> = (props) =>{
    return (
        <div class="row">
            <Icon name={props.icon} />
            <div class="row-text">
                <small>{props.label}</small>
                <span>{props.value}</span>
            </div>
            {props.children}
        </div>
    );
}

export default ProfileDetail;
