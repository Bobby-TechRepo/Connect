import { createSignal, type Component } from "solid-js";
import { PopUp} from "../components/pop-up";
import { Button } from "../components/button";
import InputError from "../components/input-error";
import type { User } from "../../common";
import { request } from "../../utils/util";
import { showToast } from "../../utils/toast";

interface DeleteUserProps{
    user: User
    done: () =>void
    cancel: () => void
}

const DeleteUser: Component<DeleteUserProps> = (props) =>{
    const [state, setState] = createSignal<{ loading: boolean, errorMessage?: string }>({ loading: false });

    const deleteUser = async () =>{
        setState({ loading: true });
        try{
            const result = await request({ url: `/api/user/`, method: "DELETE", input: { id: props.user.id } });
            if(result.isFirst){
                showToast(`${props.user.username} was deleted.`);
                props.done();
            }else{
                setState({ loading: false, errorMessage: result.second.error.message });
            }
        }catch(error){
            console.error("Failed to delete user", error);
            setState({ loading: false, errorMessage: "Can't reach the server. Check your connection and try again." });
        }
    }

    return (
        <PopUp title="Delete user?" icon="trash" danger close={state().loading ? undefined : props.cancel} actions={
            <>
                <Button onClick={props.cancel} disabled={state().loading}>Cancel</Button>
                <Button variant="danger" icon="trash" loading={state().loading} onClick={deleteUser}>Delete user</Button>
            </>
        }>
            <p><strong>{props.user.username}</strong> will be signed out and lose access. Files on this computer aren't affected. This can't be undone.</p>
            <InputError message={state().errorMessage}/>
        </PopUp>
    );
}

export default DeleteUser;
