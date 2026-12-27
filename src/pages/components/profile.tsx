import { Show } from "solid-js";
import { useUserContext } from "../providers/user";
import { useAccountsContext } from "../providers/accounts";
import { formatAccessLevel, formatRole } from "../../utils/util";
import ProfileDetail from "./profile-detail";
import Avatar from "./avatar";
import { Button } from "./button";

const Profile = () =>{
    const { sessionState } = useUserContext();
    const { openPanel } = useAccountsContext();
    const user = () => sessionState().data?.user;

    return (
        <>
            <header class="page-header">
                <div>
                    <h1>Profile</h1>
                    <p>Your account on this site.</p>
                </div>
            </header>
            <section class="card">
                <div class="profile">
                    <Avatar name={user()?.username} large />
                    <div class="row-text">
                        <strong>{user()?.username}</strong>
                        <small>{user()?.email}</small>
                    </div>
                    <Show when={user()?.role !== "admin"}>
                        <Button icon="edit" onClick={()=> openPanel("Edit Profile")}>Edit</Button>
                    </Show>
                </div>
                <ProfileDetail icon="user" label="Role" value={formatRole(user()?.role)} />
                <ProfileDetail icon="folder" label="Access" value={formatAccessLevel(user())} />
                <ProfileDetail icon="lock" label="Password" value="••••••••">
                    <Button onClick={()=> openPanel("Change Password")}>Change</Button>
                </ProfileDetail>
            </section>
        </>
    );
}

export default Profile;
