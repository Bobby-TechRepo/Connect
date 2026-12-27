import { For, type Component } from "solid-js";
import InputError from "./input-error";
import Icon from "./icon";

interface FormSelectProps{
    label: string,
    name: string,
    value: string,
    options: { value: string, label: string, disabled?: boolean }[],
    hint?: string,
    error?: string,
    valueChange: (value: string) => void
}

const FormSelect: Component<FormSelectProps> = (props) =>{
    return (
        <div class="field">
            <label for={props.name}>{props.label}</label>
            <div class="field-box field-select" classList={{ "field-box-error": Boolean(props.error) }}>
                <select id={props.name} name={props.name} onChange={(event)=> props.valueChange(event.currentTarget.value)}>
                    <For each={props.options}>
                        {(option) => <option value={option.value} selected={option.value === props.value} disabled={option.disabled}>{option.label}</option>}
                    </For>
                </select>
                <Icon name="chevronDown" size={16} />
            </div>
            <p class="field-hint">{props.hint}</p>
            <InputError message={props.error} />
        </div>
    );
}

export default FormSelect;
