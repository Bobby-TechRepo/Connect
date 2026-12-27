import { createSignal, type JSX } from "solid-js";
import type { SignUpData } from "../../common";
import { isFormValid, request } from "../../utils/util";
import FormInput from "./form-input";
import InputError from "./input-error";
import { Button } from "./button";

const SignUp = () =>{
    const [message, setMessage] = createSignal<string>();
    const [errors, setErrors] = createSignal<Partial<SignUpData> & { confirmPassword?: string }>({});
    const [loading, setLoading] = createSignal(false);

    const [email, setEmail] = createSignal("");
    const [username, setUsername] = createSignal("");
    const [password, setPassword] = createSignal("");
    const [confirmPassword, setConfirmPassword] = createSignal("");

    const register = async () =>{
        try{
            const result = await request({ url: `/auth/register`, input: { username: username(), email: email(), password: password() }, method: "POST" });
            if(result.isFirst){
                window.location.reload(); // Reload the page to reflect the login state
                return;
            }
            const response = result.second;
            setErrors(response.error.error ?? {});
            setMessage(response.error.message);
        }catch(error){
            console.error(error);
            setMessage("Can't reach the server. Check your connection and try again.");
        }
        setLoading(false);
    }
    
    const submit: JSX.EventHandler<HTMLFormElement, SubmitEvent> = (event) =>{
        event.preventDefault();
        setMessage();

        const errors = isFormValid({ 
            username: username(),
            email: email(),
            password: password(),
            confirmPassword: confirmPassword()
        });
        setErrors(errors);

        if(Object.keys(errors).length === 0){
            setLoading(true);
            register();
        }
    } 

    return (
        <form class="form" onSubmit={submit} noValidate>
            <FormInput label="Username" name="username" type="text" icon="user" autocomplete="nickname" value={username()} valueChange={setUsername} error={errors().username} />
            <FormInput label="Email" name="email" type="email" icon="mail" placeholder="you@example.com" autocomplete="username" value={email()} valueChange={setEmail} error={errors().email} />
            <FormInput label="Password" name="password" type="password" icon="lock" hint="At least 6 characters." autocomplete="new-password" value={password()} valueChange={setPassword} error={errors().password} />
            <FormInput label="Confirm password" name="confirm-password" type="password" icon="lock" autocomplete="new-password" value={confirmPassword()} valueChange={setConfirmPassword} error={errors().confirmPassword} />
            <InputError message={message()} />
            <Button type="submit" variant="primary" full loading={loading()}>Register</Button>
        </form>
    );
}

export default SignUp;
