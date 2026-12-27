import { Show } from "solid-js";
import Icon from "./icon";

const InputError = (props: { message?: string }) => {
    return (
        <Show when={props.message}>
            <div class="input-error" role="alert">
                <Icon name="alert" size={16} />
                <span>{props.message}</span>
            </div>
        </Show>
    );
}

export default InputError;
