import { createSignal, type Component, type JSX } from "solid-js";

interface SwitchProps{
    name: string,
    label: string,
    description?: string,
    checked: boolean,
    onChange: (checked: boolean) => Promise<void>
}

const IOSSwitch: Component<SwitchProps> = (props) =>{
    const [saving, setSaving] = createSignal(false);

    const change: JSX.ChangeEventHandler<HTMLInputElement, Event> = async (event) =>{
        const input = event.currentTarget;
        setSaving(true);
        await props.onChange(input.checked);
        setSaving(false);
        input.checked = props.checked; // goes back when it couldn't be saved
    }

    return (
        <label class="switch-row" for={props.name}>
            <span class="row-text">
                <span>{props.label}</span>
                <small>{props.description}</small>
            </span>
            <input id={props.name} name={props.name} type="checkbox" role="switch" class="switch" checked={props.checked} disabled={saving()} onChange={change} />
        </label>
    );
}

export default IOSSwitch;
