import { createSignal, type JSX } from "solid-js";
import { useAccountsContext } from "../providers/accounts";
import type { ChangePasswordForm } from "../../common";
import { isPassowrdValid, request } from "../../utils/util";
import { showToast } from "../../utils/toast";
import FormInput from "./form-input";
import InputError from "./input-error";
import { Button } from "./button";

const ChangePassword = () => {
    const { closePanel } = useAccountsContext();
    const [data, setData] = createSignal<ChangePasswordForm>({ oldPassword: "", newPassword: "", confirmPassword: "" });
    const [errors, setErrors] = createSignal<{ message?: string, error?: Partial<ChangePasswordForm> }>({});
    const [loading, setLoading] = createSignal(false);

    const update = (change: Partial<ChangePasswordForm>) => setData(init => ({ ...init, ...change }));

    const save = async () =>{
        setLoading(true);
        try{
            const result = await request({ url: "/api/user/password", input: data(), method: "PATCH"});
            if(result.isFirst){
                showToast("Password changed. Your other devices were signed out.");
                closePanel();
            }else{
                setErrors(result.second.error);
            }
        }catch(error){
            console.error(error);
            setErrors({ message: "Can't reach the server. Check your connection and try again." });
        }
        setLoading(false);
    }

    const submit: JSX.EventHandler<HTMLFormElement, SubmitEvent> = (event) =>{
        event.preventDefault();

        const invalid: Partial<ChangePasswordForm> = {}
        if(!data().oldPassword){
            invalid.oldPassword = "Enter your current password.";
        }
        if(!isPassowrdValid(data().newPassword)){
            invalid.newPassword = "Use at least 6 characters.";
        }
        if(data().newPassword !== data().confirmPassword){
            invalid.confirmPassword = "The passwords don't match.";
        }
        setErrors({ error: invalid });

        if(Object.keys(invalid).length === 0){
            save();
        }
    }
    
    return (
        <form class="form form-panel" onSubmit={submit} noValidate>
            <FormInput label="Current password" type="password" name="old-password" autocomplete="current-password" value={data().oldPassword} valueChange={(oldPassword)=> update({ oldPassword })} error={errors().error?.oldPassword} />
            <FormInput label="New password" type="password" name="new-password" hint="At least 6 characters." autocomplete="new-password" value={data().newPassword} valueChange={(newPassword)=> update({ newPassword })} error={errors().error?.newPassword} />
            <FormInput label="Confirm new password" type="password" name="confirm-password" autocomplete="new-password" value={data().confirmPassword} valueChange={(confirmPassword)=> update({ confirmPassword })} error={errors().error?.confirmPassword} />
            <InputError message={errors().message} />
            <div class="form-actions">
                <Button onClick={closePanel}>Cancel</Button>
                <Button type="submit" variant="primary" loading={loading()}>Change password</Button>
            </div>
        </form>
    );
}

export default ChangePassword;
