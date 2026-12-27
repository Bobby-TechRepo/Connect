import type { Component } from "solid-js";

interface LoadingProps{
    message?: string
}

const Loading: Component<LoadingProps> = (props) =>{
    return (
        <div class="state" role="status">
            <span class="spinner spinner-large" />
            <p>{props.message ?? "Loading, please wait..."}</p>
        </div>
    );
}

export default Loading;
