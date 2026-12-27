import { For, Show } from "solid-js";
import { useAppContext } from "../providers/app";
import Icon from "./icon";
import { driveOf } from "../../utils/util";

const PathBar = (props: { path: string }) => {
    const { goto } = useAppContext();

    const parts = () => props.path.split("/").filter(part => part !== "");
    const pathTo = (index: number) => `/${parts().slice(0, index + 1).join("/")}`;

    return (
        <nav class="pathbar" aria-label="Folder path">
            <Show when={!driveOf(props.path)} fallback={<Icon name="drive" size={16} />}>
                <button type="button" class="path-link" onClick={()=> goto("/")}><Icon name="home" size={16} /><span>Home</span></button>
            </Show>
            <For each={parts()}>
                {(part, index)=> (
                    <>
                        <Show when={index() > 0 || !driveOf(props.path)}><Icon name="chevronRight" size={14} /></Show>
                        <Show when={index() < parts().length - 1} fallback={<span class="path-current" aria-current="page">{part}</span>}>
                            <button type="button" class="path-link" onClick={()=> goto(pathTo(index()))}>{part}</button>
                        </Show>
                    </>
                )}
            </For>
        </nav>
    );
}

export default PathBar;
