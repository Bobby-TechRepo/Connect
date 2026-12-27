import { createSignal, type JSX } from "solid-js";
import { useAccountsContext, type CreateUserFailedResult } from "../providers/accounts";
import { isFormValid } from "../../utils/util";
import FormInput from "./form-input";
import InputError from "./input-error";
import AccessFields, { type Access } from "./access-fields";
import { Button } from "./button";

const AddUser = () => {
    const { createUser, closePanel } = useAccountsContext();
    const [username, setUsername] = createSignal("");
    const [email, setEmail] = createSignal("");
    const [access, setAccess] = createSignal<Access>({ role: "guest", accessLevel: "read-only" });
    const [formErrors, setFormErrors] = createSignal<CreateUserFailedResult>({});
    const [loading, setLoading] = createSignal(false);

    const submit: JSX.EventHandler<HTMLFormElement, SubmitEvent> = async (event) =>{
        event.preventDefault();

        const data = { username: username(), email: email(), ...access() };
        const errors = isFormValid(data, false);
        setFormErrors({ error: errors });

        if(Object.keys(errors).length === 0){
            setLoading(true);
            setFormErrors(await createUser(data));
            setLoading(false);
        }
    }
    
    return (
        <form class="form form-panel" onSubmit={submit} noValidate>
            <FormInput label="Username" type="text" name="username" icon="user" value={username()} valueChange={setUsername} error={formErrors().error?.username} />
            <FormInput label="Email" type="email" name="email" icon="mail" value={email()} valueChange={setEmail} error={formErrors().error?.email} />
            <AccessFields value={access()} change={setAccess} error={formErrors().error?.accessLevel} />
            <p class="field-hint">You'll get a link to send them, where they set their password.</p>
            <InputError message={formErrors().message} />
            <div class="form-actions">
                <Button onClick={closePanel}>Cancel</Button>
                <Button type="submit" variant="primary" loading={loading()}>Add user</Button>
            </div>
        </form>
    );
}

export default AddUser;
