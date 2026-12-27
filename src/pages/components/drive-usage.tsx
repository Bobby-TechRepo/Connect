import type { Component } from "solid-js";
import type { Drive, DriveType } from "../../common";
import type { IconName } from "./icon";
import { formatBytes } from "../../utils/util";

export const driveIcons: Record<DriveType, IconName> = { local: "drive", removable: "usb", network: "network", disc: "disc" };

// Windows warns at the same point
const isAlmostFull = (drive: Drive) => drive.type !== "disc" && drive.free < drive.total * 0.1;

const DriveUsage: Component<{ drive: Drive }> = (props) =>{
    return (
        <span class="drive-usage" classList={{ "drive-usage-full": isAlmostFull(props.drive) }}>
            <meter min={0} max={props.drive.total} value={props.drive.total - props.drive.free} aria-label="Space used" />
            <small>{formatBytes(props.drive.free)} free of {formatBytes(props.drive.total)}</small>
        </span>
    );
}

export default DriveUsage;
