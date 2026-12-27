import { createSignal, type Component, type JSX } from "solid-js";
import { isPassowrdValid, request } from "../../utils/util";
import FormInput from "./form-input";
import InputError from "./input-error";
import { Button } from "./button";

const CreatePassword: Component<{ token: string }> = (props) => {
    const [password, setPassword] = createSignal("");
    const [confirmPassword, setConfirmPassword] = createSignal("");
    const [message, setMessage] = createSignal<string>();    
    const [errors, setErrors] = createSignal<{ password?: string, confirmPassword?: string }>({});
    const [loading, setLoading] = createSignal(false);

    const save = async () =>{
        try{
            const result = await request({ url: "/auth/invite", input: { token: props.token, password: password() }, method: "POST" });
            if(result.isFirst){
                window.location.href = "/";
                return;
            }
            setMessage(result.second.error.message);
        }catch(error){
            console.error(error);
            setMessage("Can't reach the server. Check your connection and try again.");
        }
        setLoading(false);
    };

    const submit: JSX.EventHandler<HTMLFormElement, SubmitEvent> = (event) =>{
        event.preventDefault();
        setMessage();
        setErrors({});

        if(!isPassowrdValid(password())){
            setErrors({ password: "Use at least 6 characters." });
        }else if(password() !== confirmPassword()){
            setErrors({ confirmPassword: "The passwords don't match." });
        }else{
            setLoading(true);
            save();
        }
    }

    return (
        <form class="form" onSubmit={submit} noValidate>
            <FormInput label="Password" name="password" type="password" icon="lock" hint="At least 6 characters." autocomplete="new-password" value={password()} valueChange={setPassword} error={errors().password} />
            <FormInput label="Confirm password" name="confirm-password" type="password" icon="lock" autocomplete="new-password" value={confirmPassword()} valueChange={setConfirmPassword} error={errors().confirmPassword} />
            <InputError message={message()} />
            <Button type="submit" variant="primary" full loading={loading()}>Save and continue</Button>
        </form>
    );
};

export default CreatePassword;
