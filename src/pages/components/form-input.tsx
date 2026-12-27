import { createSignal, Show, type Component } from "solid-js";
import InputError from "./input-error";
import Icon, { type IconName } from "./icon";
import { IconButton } from "./button";

interface FormInputProps{
    label: string; 
    type: string, 
    placeholder?: string; 
    name: string; 
    icon?: IconName;
    hint?: string;
    error?: string;
    value?: string;
    autocomplete?: string;
    autofocus?: boolean;
    valueChange?: (value: string) =>void;
}

const FormInput: Component<FormInputProps> = (props) => {
    const [visible, setVisible] = createSignal(false);
    const type = () => props.type === "password" && visible() ? "text" : props.type;

    return (
        <div class="field">
            <label for={props.name}>{props.label}</label>
            <div class="field-box" classList={{ "field-box-error": Boolean(props.error) }}>
                <Show when={props.icon}><Icon name={props.icon!} size={18} /></Show>
                <input id={props.name} name={props.name} type={type()} value={props.value ?? ""} placeholder={props.placeholder} autocomplete={props.autocomplete} autofocus={props.autofocus} aria-invalid={Boolean(props.error)} onInput={(event)=> props.valueChange?.(event.currentTarget.value)}/>
                <Show when={props.type === "password"}>
                    <IconButton icon={visible() ? "eyeOff" : "eye"} label={visible() ? "Hide password" : "Show password"} size={18} onClick={()=> setVisible(init => !init)} />
                </Show>
            </div>
            <Show when={props.hint && !props.error}><p class="field-hint">{props.hint}</p></Show>
            <InputError message={props.error} />
        </div>
    );
}

export default FormInput;
