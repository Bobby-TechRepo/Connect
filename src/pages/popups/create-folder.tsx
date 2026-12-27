import { createSignal, type Component, type JSX } from "solid-js";
import { PopUp } from "../components/pop-up";
import FormInput from "../components/form-input";
import InputError from "../components/input-error";
import { Button } from "../components/button";
import { useAppContext } from "../providers/app";
import { request } from "../../utils/util";

interface CreateFolderProps{
    done: () =>void,
    cancel: () => void
}

const CreateFolder: Component<CreateFolderProps> = (props) =>{
    const { appState } = useAppContext();
    const [input, setInput] = createSignal("");
    const [state, setState] = createSignal<{ loading: boolean, message?: string, errors?: { name: string } }>({ loading: false });

    const submit: JSX.EventHandler<HTMLFormElement, SubmitEvent> = async (event) =>{
        event.preventDefault();

        const name = input().trim();
        if(!name){
            setState({ loading: false, errors: { name: "Enter a name for the folder." } });
            return;
        }

        setState({ loading: true });
        try{
            const result = await request({ url: "/api", method: "POST", input: { name, directory: appState().directory?.path } });
            if(result.isFirst){
                props.done();
            }else{
                setState({ loading: false, ...result.second.error });
            }
        }catch(error){
            console.error(error);
            setState({ loading: false, message: "Can't reach the server. Check your connection and try again." });
        }
    }

    return (
        <PopUp title="New folder" icon="folderPlus" close={props.cancel}>
            <form class="form" onSubmit={submit} noValidate>
                <FormInput label="Name" type="text" name="fileName" autofocus error={state().errors?.name} valueChange={setInput} value={input()} hint={`Created in ${appState().directory?.name}.`} />
                <InputError message={state().message}/>
                <div class="form-actions">
                    <Button onClick={props.cancel}>Cancel</Button>
                    <Button type="submit" variant="primary" loading={state().loading}>Create folder</Button>
                </div>
            </form>
        </PopUp>
    );
}

export default CreateFolder;
