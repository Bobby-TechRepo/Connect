import type { Component, JSX } from "solid-js";

const Progress: Component<{ value: number, max: number, label: string, start?: JSX.Element, end?: JSX.Element }> = (props) =>{
    return (
        <div class="progress">
            <progress value={props.value} max={props.max || 1} aria-label={props.label} />
            <div class="progress-text"><span>{props.start}</span><span>{props.end}</span></div>
        </div>
    );
}

export default Progress;
