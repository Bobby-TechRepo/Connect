import { createSignal, type Component, type JSX } from "solid-js";
import { useAccountsContext } from "../providers/accounts";
import { useUserContext } from "../providers/user";
import { isEmailValid, isUsernameValid } from "../../utils/util";
import type { UpdateProfileData } from "../../common";
import FormInput from "./form-input";
import InputError from "./input-error";
import { Button } from "./button";

const EditProfile: Component = () =>{
    const { updateProfile, closePanel } = useAccountsContext();
    const { sessionState } = useUserContext();

    const [username, setUsername] = createSignal(sessionState().data!.user.username);
    const [email, setEmail] = createSignal(sessionState().data!.user.email);
    const [errors, setErrors] = createSignal<UpdateProfileData & { message?: string }>({});
    const [loading, setLoading] = createSignal(false);

    const submit: JSX.EventHandler<HTMLFormElement, SubmitEvent> = async (event) =>{
        event.preventDefault();

        const invalid: UpdateProfileData = {};
        if(!isUsernameValid(username())){
            invalid.username = "Use at least 4 characters.";
        }
        if(!isEmailValid(email())){
            invalid.email = "Enter a valid email address.";
        }
        setErrors(invalid);

        if(Object.keys(invalid).length === 0){
            setLoading(true);
            const failed = await updateProfile({ username: username(), email: email() });
            setErrors({ ...failed.error, message: failed.message });
            setLoading(false);
        }
    }
    
    return (
        <form class="form form-panel" onSubmit={submit} noValidate>
            <FormInput label="Username" type="text" name="username" icon="user" value={username()} valueChange={setUsername} error={errors().username} />
            <FormInput label="Email" type="email" name="email" icon="mail" value={email()} valueChange={setEmail} error={errors().email} />
            <InputError message={errors().message}/>
            <div class="form-actions">
                <Button onClick={closePanel}>Cancel</Button>
                <Button type="submit" variant="primary" loading={loading()}>Save changes</Button>
            </div>
        </form>
    );
}

export default EditProfile;
