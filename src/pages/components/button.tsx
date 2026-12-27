import { Show, type ParentComponent } from "solid-js";
import Icon, { type IconName } from "./icon";

interface ButtonProps{
    variant?: "primary" | "secondary" | "danger" | "ghost",
    type?: "button" | "submit",
    icon?: IconName,
    loading?: boolean,
    disabled?: boolean,
    full?: boolean,
    onClick?: (event: MouseEvent) => void
}

export const Button: ParentComponent<ButtonProps> = (props) =>{
    return (
        <button type={props.type ?? "button"} class={`btn btn-${props.variant ?? "secondary"}`} classList={{ "btn-full": props.full }} disabled={props.disabled || props.loading} aria-busy={props.loading} onClick={(event)=> props.onClick?.(event)}>
            <Show when={props.loading} fallback={<Show when={props.icon}><Icon name={props.icon!} size={18} /></Show>}>
                <span class="spinner" />
            </Show>
            <span>{props.children}</span>
        </button>
    );
}

interface IconButtonProps{
    icon: IconName,
    label: string,
    size?: number,
    danger?: boolean,
    pressed?: boolean,
    class?: string,
    onClick?: (event: MouseEvent) => void
}

// The label is read out by screen readers and shown as a tooltip
export const IconButton: ParentComponent<IconButtonProps> = (props) =>{
    return (
        <button type="button" class={`icon-btn ${props.class ?? ""}`} classList={{ "icon-btn-danger": props.danger }} title={props.label} aria-label={props.label} aria-pressed={props.pressed} onClick={(event)=> props.onClick?.(event)}>
            <Icon name={props.icon} size={props.size} />
            {props.children}
        </button>
    );
}
