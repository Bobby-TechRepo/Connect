import { createSignal, type JSX } from "solid-js";
import type { SignUpData } from "../../common";
import { isEmailValid, request } from "../../utils/util";
import FormInput from "./form-input";
import InputError from "./input-error";
import { Button } from "./button";

const Login = () =>{
    const [email, setEmail] = createSignal("");
    const [password, setPassword] = createSignal("");
    const [message, setMessage] = createSignal<string>();
    const [errors, setErrors] = createSignal<Partial<SignUpData>>({});
    const [loading, setLoading] = createSignal(false);

    const login = async () => {
        try{
            const result = await request({ url: "/auth/login", input: { email: email(), password: password() }, method: "POST"});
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
    };

    const submit: JSX.EventHandler<HTMLFormElement, SubmitEvent> = (event) =>{
        event.preventDefault();
        setMessage();
        setErrors({});

        if(!isEmailValid(email())){
            setErrors({ email: "Enter a valid email address." });
        }else if(!password()){
            setErrors({ password: "Enter your password." });
        }else{
            setLoading(true);
            login();
        }
    }

    return (
        <form class="form" onSubmit={submit} noValidate>
            <FormInput label="Email" name="email" type="email" icon="mail" placeholder="you@example.com" autocomplete="username" value={email()} valueChange={setEmail} error={errors().email} />
            <FormInput label="Password" name="password" type="password" icon="lock" autocomplete="current-password" value={password()} valueChange={setPassword} error={errors().password} />
            <InputError message={message()} />
            <Button type="submit" variant="primary" full loading={loading()}>Sign in</Button>
        </form>
    );
}

export default Login;
