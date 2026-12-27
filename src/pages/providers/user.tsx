import { createContext, createEffect, createSignal, on, onMount, useContext, type ParentComponent } from "solid-js";
import type { Notification, Session, State, ThemePreference, UpdateProfileData, UserConfig } from "../../common";
import { SystmeProvider, useSystem } from "./system";
import { request } from "../../utils/util";
import { applyTheme } from "../../utils/theme";
import { showToast } from "../../utils/toast";
import useWS from "../../utils/ws-hook";

interface UserContextType{
    sessionState: () => State<Session & { notifications: Notification[] }>;
    logout: () => void;
    toggleTheme: () => void;
    isDark: () => boolean;
    // shows a saved change of the name or email, without loading the session again
    updateProfile: (data: UpdateProfileData) => void;
    updateConfig: (config: Partial<UserConfig>) => Promise<void>
    markNotificationsAsSeen: (ids: string[]) => void;
    deleteNotification: (notificationId: string) => void;
}

const UserContext = createContext<UserContextType>();
const UserContextProvider: ParentComponent = (props) => {
    const [state, setState] = createSignal<State<Session & { notifications: Notification[] }>>({ loading: true });
    const [isDark, setIsDark] = createSignal(document.body.classList.contains("dark"));
    const { systemState } = useSystem();
    const { setMessageListener, send } = useWS('/api/notifications');

    const initializeTheme = (theme: ThemePreference) => {
        applyTheme(theme);
        setIsDark(theme === "dark");
    }

    const updateTheme = async (newTheme: ThemePreference) => {
        try{
            const response = await request({ url: "/api/user/theme", method: "PATCH", input: { theme: newTheme } });
            if (!response.isFirst) {
                console.error(response.second.error);
                showToast(response.second.error.message, "error");
            }
        }catch(error){
            console.error("Failed to update theme:", error);
        }
    }

    // funtion that runs as soons as the value of systemState changes
    createEffect(on(systemState, async(value) => {
        if(value.data && !state().data){
            try {
                const result = await request({ url: '/api/user' });
                if(result.isFirst){
                    const response = result.first;
                    if(response.status === 200){
                        const session = response.data as Session & { notifications: Notification[] };
                        initializeTheme(session.config.theme || "light");
                        setState(init => ({ ...init, loading: false, data: session, error: undefined }));
                    }
                }else{
                    const response = result.second;
                    setState(init => ({ ...init, loading: false, error: response.error.message }));
                }
            } catch (error) {
                console.error("Error fetching user:", error);
                setState(init => ({ ...init, loading: false, error: "Failed to load user details" }));
            }

            setMessageListener((message)=>{
                if(message.operation === "delete"){
                    if(message.status === 200){
                        setState((init)=>{
                            const notifications = init.data?.notifications ?? [];
                            const index = notifications.findIndex((notification)=> notification.id === message.notification?.id);
                            notifications.splice(index, 1);

                            const data = { ...init.data!, notifications};
                            return {...init, data}
                        });
                    }else{
                        console.error("Failed to delete notification:", message);
                        showToast(`The notification couldn't be deleted: ${message.message}`, "error");
                    }
                }else if(message.operation === "seen"){
                    if(message.status === 200){
                        setState((init)=>{
                            const notifications = init.data?.notifications ?? [];
                            const index = notifications.findIndex((notification)=> notification.id === message.notification?.id);
                            notifications[index] = message.notification!;

                            const data = { ...init.data!, notifications};
                            return {...init, data}
                        });
                    }else{
                        console.error("Failed to delete notification:", message);
                        showToast(`The notification couldn't be marked as read: ${message.message}`, "error");
                    }
                }else if(message.operation === "notification"){
                    setState((init)=>{
                        const data = { ...init.data!, notifications: [ message.notification!, ...init.data!.notifications ] };
                        return {...init, data}
                    });
                }
            });
        }
    }, { defer: true }));

    const userContextType: UserContextType = {
        sessionState: state,
        logout: async () => {
            setState(init => ({ ...init, loading: true, error: undefined }));
            try {
                const result = await request({ url: '/auth/logout',  method: 'GET' });
                if(result.isFirst){
                    window.location.reload();
                }else{
                    const response = result.second;
                    setState(init => ({ ...init, loading: false, error: response.error.message }));
                }
            } catch (error) {
                console.error("Error logging out:", error);
                setState(init => ({ ...init, loading: false, error: "Failed to log out" }));
                showToast("You couldn't be logged out. Check your connection.", "error");
            }
        },
        toggleTheme: () => {
            const theme = isDark() ? "light" : "dark";
            initializeTheme(theme);
            updateTheme(theme);
        },
        isDark,
        updateProfile: (data) => setState(init => ({ ...init, data: { ...init.data!, user: { ...init.data!.user, ...data } } })),
        updateConfig:  async (config: Partial<UserConfig>) => {
            try{
                const result = await request({ url: "/api/user/config", method: "PATCH", input: config });
                if(result.isFirst){
                    const init = result.first;
                    if(init.status === 200){
                        const config = init.data as UserConfig;
                        const session = { ...state().data!, config }

                        setState(init =>{
                            return { ...init, data: session }
                        });
                    }
                }else{
                    const response = result.second;
                    showToast(response.error.message, "error");
                }
            }catch(error){
                console.error(error);
                showToast("The setting couldn't be saved. Check your connection.", "error");
            }
        },
        markNotificationsAsSeen: (ids: string[]) => {
            send("seen", { ids });
        },
        deleteNotification: (notificationId: string) => {
            send("delete", { id: notificationId });
        }
    };

    return (
        <UserContext.Provider value={userContextType}>
            {props.children}
        </UserContext.Provider>
    );
};

export const useUserContext = () => {
    const context = useContext(UserContext);
    if (!context) {
        throw new Error("useUserContext must be used within a UserContextProvider");
    }
    return context;
}

export const UserProvider: ParentComponent = (props) => {
    return (
        <SystmeProvider>
            <UserContextProvider>
                {props.children}
            </UserContextProvider>
        </SystmeProvider>
    );
}