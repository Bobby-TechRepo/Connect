import { useSystem } from "../pages/providers/system";
import { useUserContext } from "../pages/providers/user";

// What the signed-in user may do, to hide what the server would refuse anyway
export const useAccess = () =>{
    const { sessionState } = useUserContext();
    const { systemState } = useSystem();
    const user = () => sessionState().data?.user;

    return {
        canWrite: () => user()?.role !== "guest" && user()?.accessLevel === "read-write",
        canDownload: () => user()?.role !== "guest" || systemState().data?.allowGuestDownload === true
    };
}
