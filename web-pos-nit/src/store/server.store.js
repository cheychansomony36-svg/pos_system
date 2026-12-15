export const setServerStatus = (status) => {
    localStorage.setItem("server_status", status);
    window.dispatchEvent(new Event("server_status_change"));
}

export const getServerStatus = () => {
    return localStorage.getItem("server_status") || "";
}