import { createSignal, Show, type Component, type JSX } from "solid-js";
import type { EditUserFailed, User } from "../../common";
import { useAccountsContext } from "../providers/accounts";
import InputError from "./input-error";
import AccessFields, { type Access } from "./access-fields";
import Avatar from "./avatar";
import { Button } from "./button";

const EditUser: Component<{ user: User }> = (props) =>{
    const { updateUser, inviteUser, deleteUser } = useAccountsContext();
    const initial: Access = { role: props.user.role === "user" ? "user" : "guest", accessLevel: props.user.accessLevel };

    const [access, setAccess] = createSignal(initial);
    const [error, setError] = createSignal<EditUserFailed>({});
    const [loading, setLoading] = createSignal(false);
    const edited = () => access().role !== initial.role || access().accessLevel !== initial.accessLevel;

    const submit: JSX.EventHandler<HTMLFormElement, SubmitEvent> = async (event) =>{
        event.preventDefault();
        setLoading(true);
        setError(await updateUser({ id: props.user.id, ...access() }));
        setLoading(false);
    }
    
    return (
        <form class="form form-panel" onSubmit={submit}>
            <div class="profile">
                <Avatar name={props.user.username} large />
                <div class="row-text">
                    <strong>{props.user.username}</strong>
                    <small>{props.user.email}</small>
                </div>
            </div>
            <Show when={!props.user.initialized}>
                <div class="notice">
                    <p>{props.user.username} hasn't set a password yet.</p>
                    <Button icon="link" onClick={()=> inviteUser(props.user)}>New invite link</Button>
                </div>
            </Show>
            <AccessFields value={access()} change={setAccess} error={error().error?.accessLevel} />
            <InputError message={error().message} />
            <div class="form-actions">
                <Button variant="danger" icon="trash" onClick={()=> deleteUser(props.user)}>Delete</Button>
                <Button type="submit" variant="primary" loading={loading()} disabled={!edited()}>Save changes</Button>
            </div>
        </form>
    );
}

export default EditUser;
