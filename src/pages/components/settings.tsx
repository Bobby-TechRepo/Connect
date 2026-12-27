import { For, Show, type Component } from "solid-js";
import { useUserContext } from "../providers/user";
import { useSystem } from "../providers/system";
import IOSSwitch from "./ios-switch";

interface Setting{ name: string, label: string, description: string, checked: () => boolean, save: (checked: boolean) => Promise<void> }

const Settings: Component = () =>{
    const { sessionState, updateConfig } = useUserContext();
    const system = useSystem();

    const userConfig = () => sessionState().data!.config;
    const siteConfig = () => system.systemState().data!;

    const personal: Setting[] = [
        { name: "image-preview", label: "Image previews", description: "Show pictures in place of their icon. Uses more data.", checked: () => userConfig().imagePreview, save: (imagePreview) => updateConfig({ imagePreview }) },
        { name: "notifications", label: "Notifications", description: "Show the bell and its messages in the top bar.", checked: () => userConfig().notifications, save: (notifications) => updateConfig({ notifications }) }
    ];

    const site: Setting[] = [
        { name: "guest-signup", label: "Guest registration", description: "Anyone who can open this site can register and browse files.", checked: () => siteConfig().allowGuestSignup, save: (allowGuestSignup) => system.updateConfig({ allowGuestSignup }) },
        { name: "guest-download", label: "Guest downloads", description: "Let guests download files, not only browse and stream them.", checked: () => siteConfig().allowGuestDownload, save: (allowGuestDownload) => system.updateConfig({ allowGuestDownload }) },
        { name: "maintenance", label: "Maintenance mode", description: "Block everyone except you until it is turned off.", checked: () => siteConfig().maintenanceMode, save: (maintenanceMode) => system.updateConfig({ maintenanceMode }) }
    ];

    const Group = (props: { title: string, settings: Setting[] }) =>(
        <section class="card">
            <h2>{props.title}</h2>
            <For each={props.settings}>
                {(setting) => <IOSSwitch name={setting.name} label={setting.label} description={setting.description} checked={setting.checked()} onChange={setting.save} />}
            </For>
        </section>
    );

    return (
        <>
            <header class="page-header">
                <div>
                    <h1>Settings</h1>
                    <p>Changes are saved as you make them.</p>
                </div>
            </header>
            <Group title="Your preferences" settings={personal} />
            <Show when={sessionState().data?.user.role === "admin"}>
                <Group title="Site" settings={site} />
            </Show>
        </>
    );
}

export default Settings;
