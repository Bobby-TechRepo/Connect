import { For, Match, Show, Switch, type Component } from "solid-js";
import { useAccountsContext } from "../providers/accounts";
import type { User } from "../../common";
import { formatAccessLevel, formatRole } from "../../utils/util";
import Avatar from "./avatar";
import Loading from "./loading";
import EmptyState from "./empty-state";
import { Button, IconButton } from "./button";

const UserView: Component<{ user: User, edit: () => void }> = (props) =>{
    const { deleteUser } = useAccountsContext();

    return (
        <li class="user">
            <Avatar name={props.user.username} />
            <div class="row-text">
                <span>{props.user.username}</span>
                <small>{props.user.email}</small>
            </div>
            <div class="user-tags">
                <Show when={!props.user.initialized}><span class="tag tag-warning">Invited</span></Show>
                <span class="tag">{formatRole(props.user.role)}</span>
                <span class="tag">{formatAccessLevel(props.user)}</span>
            </div>
            <div class="user-actions">
                <IconButton icon="edit" label={`Edit ${props.user.username}`} onClick={()=> props.edit()} />
                <IconButton icon="trash" label={`Delete ${props.user.username}`} danger onClick={()=> deleteUser(props.user)} />
            </div>
        </li>
    );
}

const Users: Component<{ edit: (user: User) => void }> = (props) =>{
    const { state, openPanel } = useAccountsContext();

    const AddButton = () => <Button variant="primary" icon="userPlus" onClick={()=> openPanel("Create User")}>Add user</Button>;

    return (
        <>
            <header class="page-header">
                <div>
                    <h1>Users</h1>
                    <p>Who can sign in, and what they can do.</p>
                </div>
                <Show when={state().users.length > 0}><AddButton /></Show>
            </header>
            <section class="card">
                <Switch>
                    <Match when={state().users.length > 0}>
                        <ul>
                            <For each={state().users}>
                                {(item) => <UserView user={item} edit={()=> props.edit(item)}/>}
                            </For>
                        </ul>
                    </Match>
                    <Match when={state().loading}><Loading message="Loading users..." /></Match>
                    <Match when={state().error}><EmptyState icon="alert" title="The users can't be shown" message={String(state().error)} /></Match>
                    <Match when={true}>
                        <EmptyState icon="users" title="No users yet" message="Add someone to share your files with them."><AddButton /></EmptyState>
                    </Match>
                </Switch>
            </section>
        </>
    );
}

export default Users;
