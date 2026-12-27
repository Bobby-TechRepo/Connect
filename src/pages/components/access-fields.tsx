import type { Component } from "solid-js";
import type { AccessLevel } from "../../common";
import FormSelect from "./form-select";

export interface Access{ role: "guest" | "user", accessLevel: AccessLevel }

// The role and access level of an account. Guests can only read, so choosing guest also sets that.
const AccessFields: Component<{ value: Access, error?: string, change: (access: Access) => void }> = (props) =>{
    const isGuest = () => props.value.role === "guest";

    const changeRole = (value: string) =>{
        const role = value as Access["role"];
        props.change({ role, accessLevel: role === "guest" ? "read-only" : props.value.accessLevel });
    }

    return (
        <>
            <FormSelect label="Role" name="role" value={props.value.role} valueChange={changeRole} options={[
                { value: "guest", label: "Guest" }, 
                { value: "user", label: "User" }
            ]} />
            <FormSelect label="Access" name="access-level" value={props.value.accessLevel} error={props.error} valueChange={(value)=> props.change({ ...props.value, accessLevel: value as AccessLevel })} options={[
                { value: "read-only", label: "View only" }, 
                { value: "read-write", label: "View and edit", disabled: isGuest() }
            ]} hint={isGuest() ? "Guests can only view files." : "Editing covers uploading, moving and deleting files."} />
        </>
    );
}

export default AccessFields;
