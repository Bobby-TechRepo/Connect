import type { Component } from "solid-js";

const Avatar: Component<{ name?: string, large?: boolean }> = (props) =>{
    return <span class="avatar" classList={{ "avatar-large": props.large }} aria-hidden="true">{props.name?.trim().charAt(0).toUpperCase() || "?"}</span>;
}

export default Avatar;
